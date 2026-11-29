# Mise – Roadmap und Status

Ehrlicher Stand der Umsetzung. Legende: ✅ fertig · 🟡 teilweise · ⬜ offen.

## Phase 1 – Fundament

| Bereich                                                                          | Status | Anmerkung                                                                                                                                                   |
| -------------------------------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Projektgerüst (Nuxt 4, Nuxt UI, TS strict, ESLint, Prettier, Vitest, Playwright) | ✅     |                                                                                                                                                             |
| Architektur & Datenmodell (Dokument)                                             | ✅     | [`ARCHITECTURE.md`](ARCHITECTURE.md)                                                                                                                        |
| Datenbankschema & Migrationen                                                    | ✅     | Drizzle-Schema (38 Tabellen), Migrationen mit Advisory Lock, Readiness-/Liveness-Probes                                                                     |
| Themes & Design-Tokens (Light, Dark, System)                                     | ✅     | automatisierte WCAG-AA-Kontrasttests                                                                                                                        |
| Lokale Schriften mit Lizenzen                                                    | ✅     | Inter, Lora, JetBrains Mono                                                                                                                                 |
| Branding & App-Icons                                                             | ✅     | `pnpm icons`                                                                                                                                                |
| i18n (Deutsch, Englisch, Systemsprache)                                          | ✅     |                                                                                                                                                             |
| App-Shell (Bottom-Navigation, Sidebar, Safe Area)                                | ✅     | Bereiche Start, Kochbücher, Rezepte, Einkaufsliste zeigen noch Platzhalter                                                                                  |
| Darstellungseinstellungen (Theme, Sprache, Schriftgröße, reduzierte Animationen) | ✅     | gerätelokal; Serverspeicherung folgt mit Benutzerkonten                                                                                                     |
| PWA-Basis (Manifest, Service Worker, Offline-Fallback)                           | 🟡     | installierbar, Offline-Seiten-Cache, kontrollierter Update-Hinweis; Offline-Daten (IndexedDB), Install-Hinweis für iOS und Zustandswiederherstellung folgen |

## Phase 2 – Benutzer und Inhalte

| Bereich                                                       | Status | Anmerkung                                                                                           |
| ------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------- |
| Lokale Konten (Registrierung, Login, Logout, Passwortwechsel) | ✅     | erster Benutzer wird Administrator; `MISE_REGISTRATION=open\|invite\|closed`                        |
| Sessions, CSRF, Rate Limiting, Audit-Log                      | 🟡     | Rate Limiting aktuell im Prozessspeicher (pro Instanz); Valkey-Variante für mehrere Replikate offen |
| Einladungen                                                   | ⬜     | Datenmodell vorhanden; bei `invite` ist Registrierung derzeit nur für den ersten Benutzer möglich   |
| OIDC / SSO                                                    | ⬜     |                                                                                                     |
| Kochbücher (Service, REST, UI mit Buch-Covern)                | ✅     | Bibliothek, Detailseite, Anlegen/Bearbeiten/Löschen                                                 |
| Freigaben (Owner / Editor / Viewer)                           | ✅     | Mitglieder per E-Mail/Benutzername eines bestehenden Kontos                                         |
| Kapitel in Kochbüchern                                        | ⬜     | Datenmodell vorhanden                                                                               |
| Kochbuch-Cover-Bilder                                         | ⬜     | wartet auf Medienverwaltung; typografische Cover funktionieren                                      |
| Rezeptmodell (kanonisches Dokument, Validierung)              | ✅     | Zod-Schema inkl. Varianten, Phasen, Teilmengen, Geräte, Alerts, Provenance                          |
| Rezept-Service & REST-API                                     | ✅     | CRUD, Patch, Revisionen/Konflikte, Idempotenz, Duplikate, Suche, private Benutzerdaten              |
| Berechtigungen (serverseitig, IDOR-Schutz)                    | ✅     | Matrix-Unit-Tests und Mehrbenutzer-Integrationstests                                                |
| Rezeptbilder                                                  | ⬜     | Bild-URLs aus Importen werden noch nicht übernommen (Warnung im Ergebnis)                           |

## Phase 3–6

Noch nicht begonnen: Rezept-UI (Bibliothek, Detailansicht, Editor), Startseite mit Inhalten, Medien, MCP-Server, Kochmodus, Timer, Einkaufsliste, Offline-Sync, Docker, Compose, Helm, CI/CD, Versionierung, OpenAPI-Dokument.
