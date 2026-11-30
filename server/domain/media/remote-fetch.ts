import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import { request as httpRequest, type IncomingMessage } from 'node:http'
import { request as httpsRequest } from 'node:https'
import { BlockList, isIP } from 'node:net'
import { DomainError } from '../errors'

/**
 * SSRF-hardened download of remote images:
 * - only http/https on default or explicit ports, no credentials in URLs
 * - every resolved address must be public (private, loopback, link-local, CGNAT, multicast,
 *   documentation and IPv4-mapped/NAT64 ranges are rejected); the validated address is pinned
 *   for the connection, so DNS rebinding cannot swap it afterwards
 * - redirects are followed manually (max. 3) and re-validated
 * - hard limits for time and size; the body is aborted as soon as it exceeds the limit
 */
// Separate lists: BlockList would match IPv4 addresses against IPv4-mapped IPv6 subnets.
const blocked4 = new BlockList()
const blocked6 = new BlockList()
for (const [net, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  blocked4.addSubnet(net, prefix, 'ipv4')
for (const [net, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['::ffff:0:0', 96],
  ['64:ff9b::', 96],
  ['64:ff9b:1::', 48],
  ['100::', 64],
  ['2001::', 32],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['fec0::', 10],
  ['ff00::', 8],
] as const)
  blocked6.addSubnet(net, prefix, 'ipv6')

export function isPublicAddress(address: string): boolean {
  const family = isIP(address)
  if (family === 4) return !blocked4.check(address, 'ipv4')
  if (family === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address)
    if (mapped) return isPublicAddress(mapped[1]!)
    return !blocked6.check(address, 'ipv6')
  }
  return false
}

export interface FetchLimits {
  maxBytes: number
  timeoutMs: number
  maxRedirects: number
  allowPrivate: boolean
}

export interface RemoteFile {
  data: Buffer
  contentType: string
  finalUrl: string
}

const fail = (message: string, reason: string) =>
  new DomainError('VALIDATION', message, {
    reason,
    issues: [{ path: ['url'], code: reason, message }],
  })

function guardedLookup(allowPrivate: boolean) {
  return (
    hostname: string,
    options: { all?: boolean; family?: number },
    callback: (
      err: NodeJS.ErrnoException | null,
      address: string | LookupAddress[],
      family?: number,
    ) => void,
  ) => {
    dnsLookup(hostname, { all: true, family: options.family ?? 0 }, (err, addresses) => {
      if (err) return callback(err, '')
      const bad = addresses.find((a) => !allowPrivate && !isPublicAddress(a.address))
      if (bad || !addresses.length) {
        const e: NodeJS.ErrnoException = new Error('Address not allowed')
        e.code = 'EADDRNOTALLOWED'
        return callback(e, '')
      }
      if (options.all) callback(null, addresses)
      else callback(null, addresses[0]!.address, addresses[0]!.family)
    })
  }
}

function validateUrl(raw: string, allowPrivate: boolean): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw fail('Invalid image URL', 'invalid_url')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw fail('Only http and https URLs can be imported', 'invalid_url')
  if (url.username || url.password)
    throw fail('URLs with credentials are not allowed', 'invalid_url')
  const host = url.hostname.replace(/^\[|\]$/g, '')
  if (isIP(host) && !allowPrivate && !isPublicAddress(host))
    throw fail('The image host is not allowed', 'host_not_allowed')
  if (!allowPrivate && /(^|\.)(localhost|local|internal)$/i.test(host))
    throw fail('The image host is not allowed', 'host_not_allowed')
  return url
}

function requestOnce(url: URL, limits: FetchLimits, deadline: number): Promise<IncomingMessage> {
  const remaining = deadline - Date.now()
  if (remaining <= 0) return Promise.reject(fail('The image download timed out', 'timeout'))
  const request = url.protocol === 'https:' ? httpsRequest : httpRequest
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'GET',
        lookup: guardedLookup(limits.allowPrivate) as never,
        headers: {
          accept: 'image/avif,image/webp,image/png,image/jpeg,image/gif;q=0.9,*/*;q=0.1',
          'user-agent': 'Mise-ImageImport/1.0',
        },
        timeout: remaining,
        // Never use an ambient HTTP(S) proxy: it would bypass the address checks.
        agent: false,
      },
      resolve,
    )
    req.on('timeout', () => req.destroy(fail('The image download timed out', 'timeout')))
    req.on('error', (error: NodeJS.ErrnoException) => {
      if (error instanceof DomainError) return reject(error)
      reject(
        error.code === 'EADDRNOTALLOWED'
          ? fail('The image host is not allowed', 'host_not_allowed')
          : fail('The image could not be downloaded', 'download_failed'),
      )
    })
    req.end()
  })
}

export async function fetchRemoteImage(raw: string, limits: FetchLimits): Promise<RemoteFile> {
  const deadline = Date.now() + limits.timeoutMs
  let url = validateUrl(raw, limits.allowPrivate)
  for (let hop = 0; ; hop++) {
    const res = await requestOnce(url, limits, deadline)
    const status = res.statusCode ?? 0
    if (status >= 300 && status < 400 && res.headers.location) {
      res.resume()
      if (hop >= limits.maxRedirects) throw fail('Too many redirects', 'too_many_redirects')
      url = validateUrl(new URL(res.headers.location, url).toString(), limits.allowPrivate)
      continue
    }
    if (status !== 200) {
      res.resume()
      throw fail(`The image could not be downloaded (HTTP ${status})`, 'download_failed')
    }
    const contentType = (res.headers['content-type'] ?? '').split(';')[0]!.trim().toLowerCase()
    if (
      contentType &&
      !contentType.startsWith('image/') &&
      contentType !== 'application/octet-stream'
    ) {
      res.resume()
      throw fail('The URL does not point to an image', 'not_an_image')
    }
    const declared = Number(res.headers['content-length'])
    if (declared > limits.maxBytes) {
      res.destroy()
      throw fail('The image is too large', 'too_large')
    }
    const chunks: Buffer[] = []
    let size = 0
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => res.destroy(fail('The image download timed out', 'timeout')),
        Math.max(0, deadline - Date.now()),
      )
      res.on('data', (chunk: Buffer) => {
        size += chunk.length
        if (size > limits.maxBytes) res.destroy(fail('The image is too large', 'too_large'))
        else chunks.push(chunk)
      })
      res.on('end', () => {
        clearTimeout(timer)
        resolve()
      })
      res.on('error', (e) => {
        clearTimeout(timer)
        reject(
          e instanceof DomainError
            ? e
            : fail('The image could not be downloaded', 'download_failed'),
        )
      })
      res.on('close', () => {
        clearTimeout(timer)
        if (!res.complete) reject(fail('The image could not be downloaded', 'download_failed'))
      })
    })
    return { data: Buffer.concat(chunks), contentType, finalUrl: url.toString() }
  }
}
