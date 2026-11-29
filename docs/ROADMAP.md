# Mise – Roadmap und Status

Ehrlicher Stand der Umsetzung. Legende: ✅ fertig · 🟡 teilweise · ⬜ offen.

## Phase 1 – Fundament

| Bereich                                                                          | Status | Anmerkung                                                                  |
| -------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------- |
| Projektgerüst (Nuxt 4, Nuxt UI, TS strict, ESLint, Prettier, Vitest, Playwright) | ✅     |                                                                            |
| Architektur & Datenmodell (Dokument)                                             | ✅     | [`ARCHITECTURE.md`](ARCHITECTURE.md)                                       |
| Datenbankschema & Migrationen                                                    | ⬜     |                                                                            |
| Themes & Design-Tokens (Light, Dark, System)                                     | ✅     | automatisierte WCAG-AA-Kontrasttests                                       |
| Lokale Schriften mit Lizenzen                                                    | ✅     | Inter, Lora, JetBrains Mono                                                |
| Branding & App-Icons                                                             | ✅     | `pnpm icons`                                                               |
| i18n (Deutsch, Englisch, Systemsprache)                                          | ✅     |                                                                            |
| App-Shell (Bottom-Navigation, Sidebar, Safe Area)                                | ✅     | Bereiche Start, Kochbücher, Rezepte, Einkaufsliste zeigen noch Platzhalter |
| Darstellungseinstellungen (Theme, Sprache, Schriftgröße, reduzierte Animationen) | ✅     | gerätelokal; Serverspeicherung folgt mit Benutzerkonten                    |
| PWA-Basis (Manifest, Service Worker, Offline-Fallback)                           | ⬜     |                                                                            |

## Phase 2–6

Noch nicht begonnen: Auth & Benutzer, Kochbücher, Rezepte, Editor, REST-API, MCP-Server, Kochmodus, Timer, Einkaufsliste, Suche, Offline-Sync, Docker, Compose, Helm, CI/CD, Versionierung.
