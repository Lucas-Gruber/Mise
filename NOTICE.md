# Notices

Mise is licensed under the [PolyForm Strict License 1.0.0](LICENSE.md).

In short (the license text is authoritative): you may use Mise for noncommercial purposes
(e.g. personal self-hosting, study, hobby use, charitable and educational organizations).
You may **not** distribute it, sublicense it, or make changes or new works based on it.
Any other use – in particular commercial use – requires a separate license from the licensor.

## Third-party components

Third-party components keep their own licenses, which are not affected by the license above:

- Fonts: Inter, Lora and JetBrains Mono under the SIL Open Font License 1.1 – see
  [`public/licenses/`](public/licenses/).
- npm dependencies (Nuxt, Vue, Nuxt UI, Drizzle ORM, Zod, Workbox and others) under their
  respective licenses, as listed in each package in `node_modules` / `pnpm-lock.yaml`.
- Test-only development dependency `@axe-core/playwright` (axe-core) under the Mozilla Public
  License 2.0. It is used only by the automated accessibility tests and is not part of the
  built application or the Docker image.
