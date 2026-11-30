import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { text } from 'node:stream/consumers'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, useDb } from '../../server/db/client'
import { mediaObjects } from '../../server/db/schema'
import { RecipeDocumentInput } from '../../shared/schemas/recipe'
import {
  addMember,
  createCookbook,
  getCookbook,
  updateCookbook,
} from '../../server/domain/cookbooks/cookbook.service'
import {
  collectUnreferencedMedia,
  getMediaRendition,
  importMediaFromUrl,
  uploadMedia,
} from '../../server/domain/media/media.service'
import {
  addRecipeToCookbook,
  createRecipe,
  getRecipe,
  updateRecipe,
} from '../../server/domain/recipes/recipe.service'
import { setStorageForTests } from '../../server/storage'
import { createLocalStorage } from '../../server/storage/local'
import { resetRateLimits } from '../../server/utils/rate-limit'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

type Actor = Awaited<ReturnType<typeof createActor>>
const doc = (input: unknown) => RecipeDocumentInput.parse(input)

const image = (color: string) =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: color } })
    .jpeg()
    .toBuffer()

describe('media', () => {
  let dir: string
  let owner: Actor, viewer: Actor, stranger: Actor, mcpReadOnly: Actor
  let server: Server
  let base: string

  beforeAll(async () => {
    await setupTestDatabase({ MISE_MEDIA_IMPORT_ALLOW_PRIVATE: 'true' })
    dir = await mkdtemp(join(tmpdir(), 'mise-media-it-'))
    setStorageForTests(createLocalStorage(dir))
    resetRateLimits()
    owner = await createActor('Olga')
    viewer = await createActor('Viktor')
    stranger = await createActor('Sam')
    mcpReadOnly = await createActor('Bot', { scopes: ['recipes:read'] })
    const png = await sharp({
      create: { width: 400, height: 300, channels: 3, background: '#2f855a' },
    })
      .png()
      .toBuffer()
    server = createServer((req, res) => {
      if (req.url === '/photo.png') {
        res.writeHead(200, { 'content-type': 'image/png' })
        return res.end(png)
      }
      res.writeHead(404)
      res.end()
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(async () => {
    server.close()
    setStorageForTests(undefined)
    await rm(dir, { recursive: true, force: true })
    await closeDb()
  })

  it('stores uploads as WebP renditions and deduplicates identical files', async () => {
    const data = await image('#c05621')
    const info = await uploadMedia(owner, { kind: 'recipe_image', data })
    expect(info).toMatchObject({ kind: 'recipe_image', width: 900, height: 600 })
    expect(info.urls.w640).toBe(`/api/v1/media/${info.id}/w640`)
    expect((await readdir(join(dir, 'media', info.id))).sort()).toEqual([
      'full.webp',
      'w1280.webp',
      'w320.webp',
      'w640.webp',
    ])
    expect((await uploadMedia(owner, { kind: 'recipe_image', data })).id).toBe(info.id)
  })

  it('enforces scopes per media kind', async () => {
    const data = await image('#123456')
    await expect(uploadMedia(mcpReadOnly, { kind: 'recipe_image', data })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const token = await createActor('Tok', { scopes: ['recipes:write', 'recipes:read'] })
    await expect(uploadMedia(token, { kind: 'avatar', data })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(uploadMedia(token, { kind: 'cookbook_cover', data })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
  })

  it('serves media only to users who may see where it is used', async () => {
    const img = await uploadMedia(owner, { kind: 'recipe_image', data: await image('#aa0000') })
    // Unattached: only the uploader.
    const own = await getMediaRendition(owner, img.id, 'w320')
    expect(own.type).toBe('stream')
    if (own.type === 'stream') own.object.body.destroy()
    await expect(getMediaRendition(viewer, img.id, 'w320')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })

    const recipe = await createRecipe(
      owner,
      doc({
        title: 'Bildrezept',
        images: [{ mediaId: img.id, role: 'cover', alt: 'Kuchen' }],
      }),
    )
    expect(recipe.recipe.images).toMatchObject([{ mediaId: img.id, role: 'cover', alt: 'Kuchen' }])
    const cb = await createCookbook(owner, { title: 'Geteilt' })
    await addMember(owner, cb.id, { identifier: viewer.email, role: 'viewer' })
    await addRecipeToCookbook(owner, recipe.recipe.id, cb.id)

    const forViewer = await getMediaRendition(viewer, img.id, 'w640')
    expect(forViewer.type).toBe('stream')
    if (forViewer.type === 'stream')
      expect((await text(forViewer.object.body)).length).toBeGreaterThan(0)
    await expect(getMediaRendition(stranger, img.id, 'w640')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('does not let users reference media of others', async () => {
    const foreign = await uploadMedia(stranger, {
      kind: 'recipe_image',
      data: await image('#00aa00'),
    })
    const res = await createRecipe(
      owner,
      doc({
        title: 'Fremdbild',
        images: [{ mediaId: foreign.id, role: 'gallery' }],
      }),
    )
    expect(res.recipe.images).toEqual([])
    expect(res.warnings.map((w) => w.code)).toContain('media_not_accessible')
    await expect(
      createCookbook(owner, { title: 'Klau', coverMediaId: foreign.id }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('sets, keeps and removes cookbook cover images', async () => {
    const cover = await uploadMedia(owner, {
      kind: 'cookbook_cover',
      data: await image('#0000aa'),
    })
    const cb = await createCookbook(owner, { title: 'Mit Cover', coverMediaId: cover.id })
    expect(cb.coverMediaId).toBe(cover.id)
    const editor = await createActor('Edda')
    await addMember(owner, cb.id, { identifier: editor.email, role: 'editor' })
    // An editor may keep the existing cover (not their upload) while changing other fields.
    await updateCookbook(editor, cb.id, { title: 'Neu', coverMediaId: cover.id })
    const s = await getMediaRendition(editor, cover.id, 'w320')
    if (s.type === 'stream') s.object.body.destroy()
    expect((await updateCookbook(owner, cb.id, { coverMediaId: null })).coverMediaId).toBeNull()
    expect((await getCookbook(owner, cb.id)).coverMediaId).toBeNull()
  })

  it('imports images from URLs (also inside recipe documents)', async () => {
    const info = await importMediaFromUrl(owner, { url: `${base}/photo.png`, kind: 'step_image' })
    expect(info).toMatchObject({ width: 400, height: 300 })

    const res = await createRecipe(
      owner,
      doc({
        title: 'Importiert',
        images: [
          { url: `${base}/photo.png`, role: 'cover' },
          { url: `${base}/missing.png`, role: 'gallery' },
        ],
        steps: [{ id: 's1', body: 'Backen', images: [{ url: `${base}/photo.png` }] }],
      }),
      {},
      'mcp',
    )
    expect(res.recipe.images).toHaveLength(1)
    expect(res.recipe.images[0]!.mediaId).toBeTruthy()
    expect(res.recipe.steps?.[0]?.images?.[0]?.mediaId).toBeTruthy()
    expect(res.warnings).toContainEqual(
      expect.objectContaining({ path: ['images', 1], code: 'image_url_not_imported' }),
    )
  })

  it('garbage-collects unreferenced media after the grace period', async () => {
    const orphan = await uploadMedia(owner, { kind: 'recipe_image', data: await image('#777') })
    const used = await uploadMedia(owner, { kind: 'recipe_image', data: await image('#888') })
    const r = await createRecipe(owner, doc({ title: 'GC', images: [{ mediaId: used.id }] }))
    expect(await collectUnreferencedMedia(24)).toBe(0)
    const old = new Date(Date.now() - 48 * 3600_000)
    await useDb().update(mediaObjects).set({ createdAt: old }).where(eq(mediaObjects.id, orphan.id))
    await useDb().update(mediaObjects).set({ createdAt: old }).where(eq(mediaObjects.id, used.id))
    expect(await collectUnreferencedMedia(24)).toBeGreaterThanOrEqual(1)
    await expect(getMediaRendition(owner, orphan.id, 'w320')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    await expect(readdir(join(dir, 'media', orphan.id))).resolves.toEqual([])
    const kept = await getMediaRendition(owner, used.id, 'w320')
    if (kept.type === 'stream') kept.object.body.destroy()

    // Replacing the image detaches the old one; it is collected on the next run.
    const current = await getRecipe(owner, r.recipe.id)
    await updateRecipe(
      owner,
      r.recipe.id,
      { title: 'GC', images: [] },
      {
        expectedRevision: current.revision,
      },
    )
    expect(await collectUnreferencedMedia(24)).toBeGreaterThanOrEqual(1)
    await expect(getMediaRendition(owner, used.id, 'w320')).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })
})
