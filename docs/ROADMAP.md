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

| Bereich                                                       | Status | Anmerkung                                                                                                                               |
| ------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| Lokale Konten (Registrierung, Login, Logout, Passwortwechsel) | ✅     | erster Benutzer wird Administrator; `MISE_REGISTRATION=open\|invite\|closed`; Passwortwechsel im Profil                                 |
| Sessions, CSRF, Rate Limiting, Audit-Log                      | ✅     | Rate Limits mit Valkey instanzübergreifend, ohne Valkey pro Instanz                                                                     |
| Einladungen                                                   | ✅     | Einladungslinks für Administratoren (E-Mail-Bindung, Ablauf, Nutzungen), Verwaltung im Profil                                           |
| OIDC / SSO                                                    | ⬜     |                                                                                                                                         |
| Kochbücher (Service, REST, UI mit Buch-Covern)                | ✅     | Bibliothek, Detailseite, Anlegen/Bearbeiten/Löschen                                                                                     |
| Freigaben (Owner / Editor / Viewer)                           | ✅     | Mitglieder per E-Mail/Benutzername eines bestehenden Kontos                                                                             |
| Kapitel in Kochbüchern                                        | ✅     | Kapitel anlegen, umbenennen, sortieren, löschen (Rezepte bleiben erhalten); Modus „Anordnen“ mit Tasten statt Drag & Drop; REST und MCP |
| Kochbuch-Cover-Bilder                                         | ✅     | Foto-Cover (Hochladen, Ersetzen, Entfernen) oder typografisches Cover mit Farbpalette                                                   |
| Rezeptmodell (kanonisches Dokument, Validierung)              | ✅     | Zod-Schema inkl. Varianten, Phasen, Teilmengen, Geräte, Alerts, Provenance                                                              |
| Rezept-Service & REST-API                                     | ✅     | CRUD, Patch, Revisionen/Konflikte, Idempotenz, Duplikate, Suche, private Benutzerdaten                                                  |
| Berechtigungen (serverseitig, IDOR-Schutz)                    | ✅     | Matrix-Unit-Tests und Mehrbenutzer-Integrationstests                                                                                    |
| Rezeptbilder                                                  | ✅     | Titelbild, Galerie, Schrittbilder; Bild-URLs aus REST-/MCP-Importen werden heruntergeladen (SSRF-geschützt)                             |

## Phase 3 – Kernerlebnis

| Bereich                                      | Status | Anmerkung                                                                                                                                                                                             |
| -------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Startseite                                   | ✅     | Begrüßung, zuletzt geöffnet, Kochbücher, Favoriten, Prüfhinweis                                                                                                                                       |
| Kochbuchbibliothek & Rezepte im Kochbuch     | ✅     | Kapitel und manuelle Sortierung der Rezepte                                                                                                                                                           |
| Rezeptbibliothek (Suche, Filter, Sortierung) | ✅     |                                                                                                                                                                                                       |
| Rezeptdetailansicht                          | ✅     | Portionen, Varianten, Teilmengen, Alerts, Geräte-/Ofenangaben, private Notiz/Bewertung/Favorit                                                                                                        |
| Rezept-Editor                                | ✅     | Schnelleingabe, Phasen, Teilmengen, Geräte, Alerts, Varianten; Schritt-Overrides pro Variante, Utensilien, Nährwerte und Kategorien noch nicht in der UI editierbar (bleiben beim Speichern erhalten) |
| Bilder / Medien                              | ✅     | Upload mit Fortschritt, Verkleinerung/HEIC-Umwandlung auf dem Gerät, responsive Bilder, Vollbildansicht, Bilder im Kochmodus, Offline-Cache besuchter Bilder; Avatare noch ohne Oberfläche            |

## Phase 4 – Integrationen

| Bereich                                     | Status | Anmerkung                                                                                                 |
| ------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------------- |
| REST-API                                    | ✅     | Endpunkte mit OpenAPI-3.1-Dokument unter `/api/v1/openapi.json` (siehe [`API.md`](API.md))                |
| MCP-Server (Streamable HTTP)                | ✅     | 21 Tools inkl. `search`/`fetch` für ChatGPT-Konnektoren und `add_recipe_to_shopping_list`; Bilder per URL |
| MCP-Auth: OAuth 2.1 + PKCE, DCR, API-Tokens | ✅     | siehe [`MCP.md`](MCP.md)                                                                                  |
| Doku ChatGPT-Workflow                       | ✅     | [`MCP.md`](MCP.md)                                                                                        |

## Phase 5 – Alltagstauglichkeit

| Bereich                                      | Status | Anmerkung                                                                                                                                                                                                    |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Kochmodus                                    | ✅     | große Darstellung, Schritt-Navigation (Buttons, Wischen, Tastatur), Zutaten-Checkliste, Fortsetzen, Wake Lock                                                                                                |
| Timer                                        | ✅     | mehrere parallel, überstehen Reload/App-Wechsel/Update; Hintergrund-Benachrichtigungen auf iOS nicht zuverlässig (wird so kommuniziert)                                                                      |
| Einkaufsliste                                | ✅     | Schnelleingabe, Rezeptübernahme mit Skalierung und Zusammenfassung, Kategorien, Offline-Änderungen + Sync, Teilen per API                                                                                    |
| Teilen der Einkaufsliste in der UI           | ✅     | Teilen mit bestehenden Konten, Mitglieder entfernen bzw. Liste verlassen, Listen anlegen, umbenennen, löschen                                                                                                |
| Mehrere Rezepte auf einmal zur Einkaufsliste | ✅     | Dialog „Rezepte hinzufügen“ auf der Einkaufsliste, REST (`recipes: [...]`) und MCP (`add_recipes_to_shopping_list`); Portionen bzw. Stück je Rezept, gleiche Zutaten werden addiert (g/kg, ml/l umgerechnet) |
| Einkaufsliste in Bring!                      | ⬜     | Wunsch: Einträge der Mise-Einkaufsliste in eine Bring!-Liste übernehmen bzw. synchronisieren                                                                                                                 |
| Einkaufsliste in Home Assistant              | ⬜     | Wunsch: Mise-Einkaufsliste als Home-Assistant-Liste (To-do-Entität) nutzbar machen                                                                                                                           |
| Suche                                        | ✅     | Volltext, Trigramm, Filter                                                                                                                                                                                   |
| Offline                                      | 🟡     | besuchte Seiten, Kochmodus, Timer und Einkaufsliste offline nutzbar; kein vollständiger Offline-Datenabgleich aller Rezepte                                                                                  |

## Phase 6 – Produktion

| Bereich                                       | Status | Anmerkung                                                                                                                                                                              |
| --------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Docker-Image                                  | ✅     | Multi-Stage, Non-Root, Healthcheck, amd64/arm64 im Release                                                                                                                             |
| Docker Compose                                | ✅     | eingebautes oder externes PostgreSQL                                                                                                                                                   |
| Helm-Chart + Rancher `questions.yml`          | ✅     | gelintet, gerendert und inhaltlich geprüft (`pnpm chart:check`); manuell in einem Rancher-Cluster installiert, automatische Cluster-Installation in CI fehlt noch                      |
| CI/CD, Releases (GHCR, OCI-Chart, Helm-Index) | ✅     | erster echter Release-Lauf (`v0.1.0-rc.1`) erfolgreich: Image amd64/arm64, OCI-Chart, GitHub-Release, Helm-Index                                                                       |
| Versionierung (`pnpm release:version`)        | ✅     |                                                                                                                                                                                        |
| Valkey                                        | ✅     | optional: gemeinsame Rate Limits über alle Replikate (Helm: builtin/external, Compose-Profil); Fallback auf Zählung pro Instanz                                                        |
| Medien (Local Storage / S3)                   | ✅     | WebP-Varianten ohne Metadaten, Berechtigungsprüfung je Bild, Aufräumen ungenutzter Uploads; Helm: PVC oder S3; S3 nur gegen Unit-Tests der Signatur geprüft, nicht gegen echten Bucket |
| OIDC / SSO                                    | ⬜     |                                                                                                                                                                                        |
| OpenAPI-Dokument                              | ✅     | aus den Zod-Schemas erzeugt; Test auf Vollständigkeit und Spezifikationskonformität                                                                                                    |
| Admin-CLI (Passwort zurücksetzen)             | ✅     | `reset-password` (mit erzwungenem Passwortwechsel), `set-role`, `set-status`, `list-users`; im Image unter `node .output/server/admin.ts`                                              |
