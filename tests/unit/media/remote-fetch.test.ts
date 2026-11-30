import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { fetchRemoteImage, isPublicAddress } from '../../../server/domain/media/remote-fetch'

describe('isPublicAddress', () => {
  it.each([
    ['93.184.216.34', true],
    ['2606:2800:220:1:248:1893:25c8:1946', true],
    ['127.0.0.1', false],
    ['10.1.2.3', false],
    ['172.20.0.1', false],
    ['192.168.1.10', false],
    ['169.254.169.254', false],
    ['100.64.0.1', false],
    ['0.0.0.0', false],
    ['::1', false],
    ['fd00::1', false],
    ['fe80::1', false],
    ['::ffff:127.0.0.1', false],
    ['::ffff:10.0.0.1', false],
    ['64:ff9b::a00:1', false],
    ['not-an-ip', false],
  ])('%s → %s', (ip, expected) => {
    expect(isPublicAddress(ip)).toBe(expected)
  })
})

describe('fetchRemoteImage', () => {
  let server: Server
  let base: string
  const limits = { maxBytes: 1024, timeoutMs: 2000, maxRedirects: 2, allowPrivate: true }

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.url === '/ok') {
        res.writeHead(200, { 'content-type': 'image/png' })
        return res.end(Buffer.alloc(100, 1))
      }
      if (req.url === '/big') {
        res.writeHead(200, { 'content-type': 'image/png' })
        return res.end(Buffer.alloc(5000, 1))
      }
      if (req.url === '/html') {
        res.writeHead(200, { 'content-type': 'text/html' })
        return res.end('<html>')
      }
      if (req.url?.startsWith('/redirect/')) {
        const n = Number(req.url.split('/')[2])
        res.writeHead(302, { location: n > 0 ? `/redirect/${n - 1}` : '/ok' })
        return res.end()
      }
      if (req.url === '/to-metadata') {
        res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data' })
        return res.end()
      }
      if (req.url === '/slow') return void setTimeout(() => res.end(), 5000)
      res.writeHead(404)
      res.end()
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => {
    server.closeAllConnections()
    server.close()
  })

  it('downloads images', async () => {
    const file = await fetchRemoteImage(`${base}/ok`, limits)
    expect(file.data.length).toBe(100)
    expect(file.contentType).toBe('image/png')
  })

  it('blocks private addresses unless explicitly allowed', async () => {
    await expect(
      fetchRemoteImage(`${base}/ok`, { ...limits, allowPrivate: false }),
    ).rejects.toMatchObject({ details: { reason: 'host_not_allowed' } })
    await expect(
      fetchRemoteImage(`http://localhost:${new URL(base).port}/ok`, {
        ...limits,
        allowPrivate: false,
      }),
    ).rejects.toMatchObject({ details: { reason: 'host_not_allowed' } })
    await expect(
      fetchRemoteImage('http://[::1]/x', { ...limits, allowPrivate: false }),
    ).rejects.toMatchObject({ details: { reason: 'host_not_allowed' } })
  })

  it('re-validates redirect targets', async () => {
    await expect(
      fetchRemoteImage(`${base}/to-metadata`, { ...limits, allowPrivate: false }),
    ).rejects.toMatchObject({ details: { reason: 'host_not_allowed' } })
    expect((await fetchRemoteImage(`${base}/redirect/1`, limits)).data.length).toBe(100)
    await expect(fetchRemoteImage(`${base}/redirect/5`, limits)).rejects.toMatchObject({
      details: { reason: 'too_many_redirects' },
    })
  })

  it('enforces size, type and time limits', async () => {
    await expect(fetchRemoteImage(`${base}/big`, limits)).rejects.toMatchObject({
      details: { reason: 'too_large' },
    })
    await expect(fetchRemoteImage(`${base}/html`, limits)).rejects.toMatchObject({
      details: { reason: 'not_an_image' },
    })
    await expect(
      fetchRemoteImage(`${base}/slow`, { ...limits, timeoutMs: 300 }),
    ).rejects.toMatchObject({ details: { reason: 'timeout' } })
    await expect(fetchRemoteImage(`${base}/missing`, limits)).rejects.toMatchObject({
      details: { reason: 'download_failed' },
    })
  })

  it('rejects credentials and non-http schemes', async () => {
    await expect(fetchRemoteImage('http://u:p@example.com/x.png', limits)).rejects.toMatchObject({
      details: { reason: 'invalid_url' },
    })
    await expect(fetchRemoteImage('file:///etc/passwd', limits)).rejects.toMatchObject({
      details: { reason: 'invalid_url' },
    })
  })
})
