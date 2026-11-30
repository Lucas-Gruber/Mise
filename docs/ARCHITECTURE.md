# Mise – Architektur

> Dieses Dokument beschreibt die **Zielarchitektur** von Mise. Was davon bereits umgesetzt ist, steht in [`ROADMAP.md`](ROADMAP.md). Spezifikation: [`MASTERPROMPT.md`](MASTERPROMPT.md).

## Überblick

Mise ist ein **modularer Monolith** auf Basis von Nuxt 4 (Vue 3, Nitro):

- `app/` – Web-App / PWA (Vue-Komponenten, Composables, Seiten, Layouts)
- `server/` – Nitro-Server: REST-API, MCP-Server, Auth, Domain-Logik, Datenbank, Storage
- `shared/` – reines TypeScript + Zod, von Client **und** Server genutzt (Schemas, Einheiten, Mengenlogik)

**Grundregel:** REST-API, Web-App (über die REST-API) und MCP-Server nutzen **dieselben Domain-Services** in `server/domain/` und dieselben Berechtigungsprüfungen in `server/permissions/`. REST-Routen und MCP-Tools sind dünne Adapter: validieren → Actor bestimmen → Service aufrufen → Ergebnis abbilden. Sie greifen nie direkt auf die Datenbank zu.

Stack: PostgreSQL ≥ 15 (Erweiterung `pg_trgm`), Drizzle ORM mit Treiber `postgres`, Zod 4, offizielles MCP SDK, optional Valkey, Local Storage oder S3.

## Ordnerstruktur

```
server/
  db/
    client.ts          # postgres()-Pool + drizzle(); Poolgröße, SSL, statement_timeout aus validierter Konfiguration
    schema/            # eine Datei pro Kontext; index.ts exportiert alles + Relations
    migrations/        # von drizzle-kit erzeugtes SQL (committet); niemals `drizzle-kit push` in Produktion
    migrate.ts         # Migrationsrunner mit Advisory Lock (siehe unten)
    tx.ts              # withTx(fn), Typ DbOrTx
    search.ts          # Suchindex-Neuberechnung, Such-SQL
  permissions/         # actor.ts, scopes.ts, recipe.ts, cookbook.ts, shopping.ts, media.ts, admin.ts
  domain/              # einzige Business-Logik (recipes, cookbooks, shopping, users, preferences, equipment,
                       # categories, media, auth, tokens, oauth, audit, idempotency)
  storage/             # StorageDriver-Interface + Schlüssel (driver.ts), local.ts, s3.ts (aws4fetch)
  api/v1/              # Nitro-Routen (REST)
  routes/              # /mcp (Streamable HTTP), /oauth/*, /.well-known/*
  mcp/                 # MCP-Server-Factory, ein Tool pro Datei, Auth, Fehlerabbildung
  middleware/          # Request-ID, Actor (Session | API-Token | OAuth-Token), CSRF (Origin-Prüfung)
  utils/               # HTTP-Fehler, Keyset-Paginierung, Validierung
  config/              # Zod-Schema der Laufzeitkonfiguration; Abbruch beim Start bei ungültiger Konfiguration
  jobs/                # Media-GC, Purge, Idempotency-Ablauf, Audit-Retention; je Job per pg_try_advisory_lock

shared/
  schemas/             # common, quantity, recipe, step-settings, cookbook, shopping, preferences, equipment, media, mcp
  units/               # catalog.ts (Einheitenkatalog), convert.ts
  quantity/            # scale.ts, format.ts (Brüche, Locale), parse.ts, merge.ts (Einkaufsliste)
  recipe/              # alerts-markdown.ts, times.ts, variants.ts, refs.ts (Teilmengen)
  constants/           # equipment.ts, oven.ts
```

Konventionen: Jede Service-Funktion erhält `(actor: ActorContext, …)` als erstes Argument und prüft selbst die Berechtigung. Repositories akzeptieren `DbOrTx`.

## Datenbank

Konventionen:

- **IDs:** `uuid`, in der App als UUIDv7 erzeugt (keine Postgres-Versionsabhängigkeit, gute Index-Lokalität). Keine fortlaufenden IDs.
- **Zeitstempel:** `timestamptz`; `created_at`/`updated_at` `not null default now()`.
- **Mengen:** `double precision`; Anzeige rundet bzw. rastet auf Brüche ein.
- **Enums:** `pgEnum` nur für kleine, stabile Mengen. Wachsende Mengen (Einheiten, Geräte, Ofenmodi, Varianten, Quellentypen) als `text`, validiert durch Zod.
- **Groß-/Kleinschreibung:** eindeutige Ausdrucksindizes auf `lower(col)`.
- Nur die Erweiterung `pg_trgm` wird benötigt (als „trusted“ auch auf verwalteten Clustern wie CloudNativePG nutzbar).

pgEnums: `user_role(admin,user)`, `user_status(active,disabled,pending)`, `cookbook_role(owner,editor,viewer)`, `cookbook_visibility(members,instance)`, `recipe_status(draft,published)`, `alert_kind(note,tip,important,warning,caution)`, `media_status(pending,ready,failed)`, `actor_type(user,api_token,oauth_client,system)`, `list_role(owner,editor)`.

### Identität und Authentifizierung

- **users**: id, email (unique `lower(email)` wenn gesetzt), email_verified_at, username (unique `lower`), display_name, avatar_media_id, role, status, last_login_at, Zeitstempel, deleted_at.
- **password_credentials**: user_id (PK), password_hash (argon2id, PHC-String), must_change, changed_at.
- **auth_identities** (OIDC): user_id, provider, subject, email_at_link, claims (keine Tokens), last_used_at. Unique `(provider, subject)`. Verknüpfung **ausschließlich** über `(provider, subject)`; Verknüpfung mit bestehendem lokalem Konto nur, wenn der Benutzer eingeloggt ist oder die IdP-E-Mail verifiziert und `autoLinkVerifiedEmail` aktiviert ist.
- **sessions**: id = sha256 des Tokens (Rohtoken nur im Cookie), user_id, auth_method, last_seen_at, expires_at, idle_expires_at, user_agent, ip_prefix (gekürzt), revoked_at. Sessions liegen in Postgres → mehrere Replikate funktionieren ohne Valkey. OIDC-State/Nonce/PKCE in einem verschlüsselten, kurzlebigen Cookie.
- **invitations** (+ **invitation_redemptions**): token_hash, type (`server`|`cookbook`), optionale E-Mail-Bindung, Server-Rolle bzw. Kochbuch + Rolle (nie `owner`), max_uses, use_count, expires_at, revoked_at.
- **api_tokens**: persönliche Tokens `mise_pat_<base62>`, gespeichert als sha256, mit Präfix zur Anzeige, Scopes, Ablauf, Widerruf.

### MCP-OAuth (eigener Autorisierungsserver, unabhängig von OIDC)

Mise ist sein eigener OAuth-2.1-Autorisierungsserver für MCP: PKCE S256 Pflicht, Resource Indicators (RFC 8707, `resource` = MCP-URL, Tokens audience-gebunden), Protected Resource Metadata (RFC 9728), AS Metadata (RFC 8414), Dynamic Client Registration (RFC 7591) und Client ID Metadata Documents.

- **oauth_clients**, **oauth_grants** (Zustimmung je Benutzer/Client; Grundlage für „autorisierte Clients“ und Widerruf), **oauth_authorization_codes** (60 s), **oauth_tokens** (Access 1 h, Refresh 30 Tage gleitend, Rotation mit Wiederverwendungserkennung → gesamter Grant wird widerrufen).
- Scopes: `recipes:read`, `recipes:write`, `cookbooks:read`, `cookbooks:write`, `shopping:write`, `profile:read`. Sessions erhalten `*`. Effektive Berechtigung = Token-Scope ∧ Benutzerberechtigung.

### Audit und Idempotenz

- **audit_events**: Zeitpunkt, Actor-Typ, Benutzer, Credential, OAuth-Client, Aktion (`recipe.create`, `auth.login.failed`, …), Ziel, Ergebnis, Request-ID, gekürzte IP, User-Agent, Metadaten (nur freigegebene Schlüssel, nie Secrets oder Bodies). Retention-Job (Standard 180 Tage).
- **idempotency_keys**: unique `(user_id, scope, key)`, request_hash, state, gespeicherte Antwort, Ablauf (24 h, max. 7 Tage). Gleicher Schlüssel + gleicher Hash → gespeicherte Antwort; anderer Hash → `409 IDEMPOTENCY_KEY_REUSED`; laufend → `409 IN_PROGRESS`.

### Kochbücher

- **cookbooks**: owner_id, title, subtitle, description (Markdown), cover_media_id, cover_style (typografisches Cover-Preset), visibility, sort_mode, language, Zeitstempel, deleted_at. „Persönlich“ vs. „gemeinsam“ wird aus der Mitgliederzahl abgeleitet.
- **cookbook_members**: `(cookbook_id, user_id)`, role; genau ein Owner per partiellem Unique-Index.
- **cookbook_chapters**: title, description, sort_key.
- **cookbook_recipes**: `(cookbook_id, recipe_id)`, chapter_id (zusammengesetzter FK, damit ein Kapitel nicht zu einem anderen Kochbuch gehören kann), sort_key per Fractional Indexing (gleichzeitiges und Offline-Umsortieren betrifft nur eine Zeile), added_by.
- **cookbook_user_state**: last_opened_at, pinned, Sortierung in der Bibliothek.

### Rezepte (normalisiert, beim Speichern transaktional ersetzt)

**recipes**: owner_id, title, description, language (unabhängig von der UI-Sprache), status (`draft`|`published`), needs_review, Ertrag (`yield_amount`, `yield_unit` = servings|pieces|custom, `yield_label`, `yield_scalable`), scaling_note, difficulty, times (JSONB `{prep,cook,bake,rest,chill,total}` je `{min,max?}` in Minuten), total_time_minutes (denormalisiert), tools (JSONB), nutrition (JSONB), Aufbewahrung/Haltbarkeit, Quelle (type, name, url, url_normalized, author, note), author_name, origin, duplicated_from_recipe_id, provenance (JSONB), import_meta (JSONB), equipment_keys (`text[]`, denormalisiert), tags (`text[]`), search_vector, search_text, content_fingerprint (Duplikaterkennung), revision, Zeitstempel, deleted_at (Soft Delete, Purge nach 30 Tagen).

Kindtabellen (alle mit `recipe_id` cascade, `unique(id, recipe_id)` als Ziel zusammengesetzter FKs und Index `(recipe_id, position)`):

- **recipe_ingredient_groups**: title, note.
- **recipe_variants**: kind (`manual|thermomix|monsieur_cuisine|kitchen_machine|hand_mixer|airfryer|oven|stove|…`), equipment_key, label, description, is_base (höchstens eine Basisvariante).
- **recipe_phases**: kind (`prep|dough|rest|shape|bake|cool|decorate|serve|custom`), title, description.
- **recipe_ingredients**: group_id, variant_id (null = alle Varianten), name, name_key (normalisiert), preparation, note, strukturierte Menge (`q_kind` = exact|range|to_taste|as_needed|unspecified, `q_value`, `q_min`, `q_max`, `unit`, `unit_text`, `display_text`), scaling (`linear|discrete|fixed`), optional, alternative_of_id (eine Ebene), shopping_category, food_key, provenance. CHECK-Constraints sichern die Konsistenz der Mengenfelder.
- **recipe_steps**: position, phase_id, variant_id, title, body (sicheres Markdown), settings (JSONB `StepSettings`), provenance.
- **recipe_step_ingredients**: Verknüpfung Schritt ↔ Zutat mit Teilmengen (`amount_mode` = full|fraction|quantity|remaining), note. Zusammengesetzte FKs garantieren, dass Schritt und Zutat zum selben Rezept gehören.
- **recipe_step_variant_overrides**: variantenspezifischer Titel/Text/Settings oder `omit`.
- **recipe_alerts**: kind (NOTE…CAUTION), title, body, Ebene Rezept / Phase / Schritt, optional variantenspezifisch.
- **recipe_media**: media_id, role (`cover|gallery|step`), step_id, caption, alt_text.
- **recipe_revisions**: vollständige Dokument-Snapshots (letzte 20) für Rückgängig und Konfliktdiagnose.

**Speicherstrategie:** Editor, REST und MCP speichern ein komplettes Rezeptdokument über `recipeService.save`: Zod-Validierung → semantische Validierung → Normalisierung (lokale Referenzschlüssel → UUIDs) → in einer Transaktion Kinder ersetzen → Suchindex neu berechnen → Revision speichern. IDs bleiben stabil, weil das Dokument sie mitführt. Außerhalb des Rezeptinhalts gibt es keine harten FKs auf Zutaten/Schritte.

### Taxonomie

- **categories** (System- oder benutzereigene Kategorien) und **recipe_categories**.
- **Tags** als `recipes.tags text[]` (keine globale Tag-Tabelle, damit Tag-Namen nicht zwischen Benutzern sichtbar werden).

### Private Benutzerdaten

- **recipe_user_data** `(user_id, recipe_id)`: favorite, rating (1–5), personal_note, last_opened_at, last_cooked_at, cook_count, bevorzugte Variante und Portionen. Immer mit `user_id = actor.userId` abgefragt – bleibt privat, auch in gemeinsamen Kochbüchern.
- **user_preferences**: locale, theme, font_scale, reduced_motion, unit_system, temperature_unit, bevorzugte Zubereitungsarten, Standardportionen, UI-Einstellungen.
- **user_equipment**: Küchengeräte mit Modell und Aufsätzen.

### Einkaufslisten

- **shopping_lists** (mit `change_seq` für Synchronisierung), **shopping_list_members**, **shopping_list_items** (clientseitig erzeugte IDs für Offline-Anlage, strukturierte Menge, merge_group, category, checked, Tombstones), **shopping_list_item_sources** (Herkunft aus Rezepten inkl. Skalierung, damit ein Rezept wieder abgezogen werden kann).
- Sync: Jede Änderung erhöht `change_seq` der Liste in derselben Transaktion; Clients holen `?sinceSeq=` (inkl. Tombstones) und senden Operationen mit Item-IDs; Konflikte: Last-Writer-Wins pro Eintrag.

### Medien

- **media_objects**: uploaded_by, kind, status, storage_key (nur in `storage/driver.ts` erzeugt und validiert), mime_type, Größe, Maße, sha256, thumbhash, renditions (JSONB), source_url.
- Es werden **keine öffentlichen URLs** gespeichert. Auslieferung über `/api/v1/media/{id}/{rendition}`: Standard ist Streamen durch Mise (lokal und S3); mit `MISE_S3_REDIRECT=true` leitet S3 auf eine kurzlebige signierte URL um. `Cache-Control: private`. Verarbeitung in `server/domain/media/` (sharp: Autorotation, Metadaten entfernt, WebP-Varianten w320/w640/w1280/full ≤ 2048 px), Remote-Import mit SSRF-Schutz in `remote-fetch.ts`.
- Duplizierte Rezepte teilen sich `media_id`. Ein GC-Job (Nitro-Plugin `server/plugins/02.media-gc.ts`, alle 6 h) entfernt nicht referenzierte Medien nach 24 h; erst die Zeile (mit erneuter Referenzprüfung), dann die Dateien.

### Herkunft von Angaben (Provenance)

JSONB-Map pro Entität: `{ "<feldpfad>": { "status": "confirmed"|"agent_added"|"estimated"|"unknown", "note"?: string } }`. Fehlender Schlüssel = `confirmed`; `unknown` = Wert bewusst leer, UI zeigt „unbekannt“. Bearbeitet ein Mensch ein Feld, wird der Schlüssel entfernt. MCP-Importe setzen standardmäßig `agent_added`; sind nicht bestätigte Angaben vorhanden, wird `needs_review = true`.

### Volltextsuche

Beim Speichern in derselben Transaktion: gewichteter `tsvector` (Titel A, Tags/Zutaten B, Beschreibung C) mit sprachabhängiger Konfiguration (`german`/`english`/`simple`) plus `search_text` für Trigramm-Suche (Tippfehler, Teilwörter). Abfragen laufen immer innerhalb des Sichtbarkeits-Prädikats und nutzen Keyset-Paginierung. Filter: Kategorien, Tags, Kochbuch, Favoriten, Bewertung, Geräte, Zeit.

## Berechtigungen

```ts
type ActorContext = {
  userId: string
  role: 'admin' | 'user'
  via: 'session' | 'api_token' | 'oauth' | 'system'
  scopes: ReadonlySet<string> // '*' für Sessions
  credentialId?: string
  oauthClientId?: string
  requestId: string
}
```

Rezepte (Zugriff über Eigentum oder die beste Rolle in einem Kochbuch, das das Rezept enthält):

- **ansehen:** nicht gelöscht und (Eigentümer **oder** Owner/Editor eines enthaltenden Kochbuchs **oder** veröffentlicht und Viewer bzw. instanzweit sichtbar). Entwürfe sehen nur Eigentümer sowie Owner/Editoren.
- **bearbeiten:** Eigentümer oder Owner/Editor eines enthaltenden Kochbuchs.
- **löschen / übertragen:** nur Eigentümer.
- **duplizieren:** wer ansehen darf; die Kopie gehört dem Duplizierenden.
- **private Daten (Favorit, Notiz, Bewertung):** wer ansehen darf.

Kochbücher: ansehen = Mitglied oder instanzweit sichtbar; bearbeiten (Titel, Cover, Kapitel, Reihenfolge, Rezepte hinzufügen/entfernen) = Owner/Editor; Mitglieder, Sichtbarkeit, Löschen, Übertragen = Owner. Ein Rezept darf nur in ein Kochbuch gelegt werden, wenn man das Kochbuch bearbeiten **und** das Rezept bearbeiten darf.

Einkaufslisten: ansehen/bearbeiten = Mitglied; Mitglieder/Löschen = Owner. Medien: sichtbar, wenn selbst hochgeladen, an einem sichtbaren Rezept/Kochbuch hängend oder Profilbild.

**Administratoren** verwalten Benutzer, Einladungen, OIDC, Servereinstellungen und Audit-Log, haben aber **keinen impliziten Lesezugriff auf private Inhalte**. Wiederherstellung per CLI (`mise admin create|reset-password|enable-local-login`).

**Schutz vor IDOR:**

1. Ressourcen werden nur über zugriffsgeprüfte Abfragen geladen; keine ungeprüften `findById` außerhalb der Repositories.
2. Nicht sichtbar → 404 (keine Existenz-Leaks); sichtbar, aber nicht erlaubt → 403.
3. Listen und Suchen enthalten immer das Sichtbarkeits-Prädikat; Benutzerdaten immer nach `actor.userId`.
4. Zusammengesetzte FKs verhindern rezeptübergreifende Referenzen auf Datenbankebene.
5. Referenzierte fremde Entitäten (Medien, Kategorien, Kochbücher, Kapitel) werden jeweils selbst geprüft.
6. Integrationstest-Matrix: jeder Endpunkt und jedes MCP-Tool für Owner, Editor, Viewer, Fremde und Admin.

## Kanonisches Rezeptdokument

Ein Zod-Schema in `shared/schemas/recipe.ts` dient Editor, REST und MCP (`get_recipe_schema` liefert es per `z.toJSONSchema()`; Eingabeschemas verzichten deshalb auf `.transform`).

- **Menge (`Quantity`):** `kind` = exact (`value`) | range (`min`, `max`) | to_taste | as_needed | unspecified, plus `unit` (Katalogcode oder `null` = reine Anzahl), `unitText` (freie Einheit), `text` (Original-/Anzeigetext), `scaling` (`linear|discrete|fixed`, Standard aus der Einheit).
- **Dokument:** Titel, Beschreibung, Sprache, Status, Ertrag, Schwierigkeit, Zeiten, Kategorien, Tags, Utensilien, Quelle, Autor/Herkunft, Aufbewahrung, Nährwerte, Bilder, Varianten, Zutatengruppen mit Zutaten (inkl. Alternativen), **entweder** Phasen mit Schritten **oder** Schritte, Alerts auf Rezept-/Phasen-/Schrittebene, Provenance.
- **Schritt:** Titel, Text, Variante, `StepSettings` (Dauer, Timer, Temperatur, Ofen mit Modus/Vorheizen/Einschub, Gerät mit Modus/Aufsatz/Stufe/Linkslauf), Zutatenreferenzen mit Teilmengen, Variantenüberschreibungen, Bilder, Alerts.
- **Referenzen:** UUID eines bestehenden Kindes **oder** ein agent-lokaler Schlüssel (`[A-Za-z0-9_-]{1,64}`), der beim Speichern auf UUIDs abgebildet wird.
- **Schreiboptionen:** `cookbookId`, `chapterId`, `idempotencyKey`, `expectedRevision` (bei Updates Pflicht → Konflikterkennung), `duplicatePolicy` (`warn|skip|create`), `markReviewed`. Ergebnis: Dokument, Revision, Warnungen, mögliche Duplikate.
- **Teilupdates (`RecipePatch`):** Teilmenge der obersten Schlüssel; der Service lädt, patcht, validiert und speichert über denselben Pfad.

### Einheitenkatalog

| Dimension (Basis)            | Codes                                                                                                                                                                                                |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Masse (g)                    | `mg`, `g`, `kg`, `oz`, `lb`                                                                                                                                                                          |
| Volumen (ml)                 | `ml`, `cl`, `dl`, `l`, `tsp` (TL), `tbsp` (EL), `fl_oz`, `cup`, `pint`, `quart`, `gallon`, `drop`                                                                                                    |
| Länge (mm)                   | `mm`, `cm`, `in`                                                                                                                                                                                     |
| Anzahl (keine Umrechnung)    | `piece` (Stück), `clove` (Zehe), `slice`, `bunch` (Bund), `sprig`, `stalk`, `leaf`, `head`, `package` (Packung), `sachet` (Päckchen), `can` (Dose), `jar`, `bottle`, `cube`, `bag`, `cup_de` (Tasse) |
| Ungefähr (nicht umrechenbar) | `pinch` (Prise), `knife_tip` (Messerspitze), `dash` (Schuss), `handful` (Handvoll)                                                                                                                   |

## Skalierung und Einkaufsliste

- **Faktor** `f = Zielertrag / yield.amount`; ohne Ertrag keine Skalierung; `yield_scalable = false` → Hinweis.
- `linear`: skalieren, dann sinnvoll runden (g/ml: < 10 → 0,5er-Schritte, < 100 → 1, < 1000 → 5, sonst 10). `discrete`: auf ½ (unter 3) bzw. ganze Zahlen einrasten, bei > 10 % Abweichung „ca.“. `fixed`: nie skalieren. Nach Geschmack / nach Bedarf / unbestimmt: nie skalieren.
- **Nie skaliert:** Zeiten, Temperaturen, Stufen, Einschubhöhen, Timer.
- **Brüche:** Einrasten auf ⅛ ¼ ⅓ ½ ⅔ ¾ (5 % Toleranz, gemischte Zahlen wie „1½“), sonst lokalisierte Dezimalzahl.
- **Teilmengen in Schritten:** full, fraction × Menge, eigene Menge (mitskaliert), remaining (Rest nach vorherigen Schritten).
- **Einheitensystem:** Umrechnung metrisch ↔ imperial nur bei der Anzeige und nur, wenn aktiviert; Anzahl- und ungefähre Einheiten werden nie umgerechnet. °C ↔ °F gerundet auf 5°.
- **Einkaufsliste:** Optionale Zutaten standardmäßig ausgeschlossen, bei Alternativen nur die primäre, aktive Variante. Zusammenführung nach `(name_key, merge_group)`: Masse/Volumen/Länge über die Basiseinheit, Anzahl nur bei gleicher Einheit, nach Geschmack/frei ohne Arithmetik. Masse und Volumen werden nie miteinander verrechnet (keine Dichtedaten). Herkunft je Beitrag wird gespeichert.

## Migrationen bei mehreren Replikaten

- `drizzle-kit generate` → SQL unter `server/db/migrations` (committet, reviewbar). Die erste Migration legt `pg_trgm` an.
- Runner (`server/db/migrate.ts`) mit eigener Verbindung und **Session-Advisory-Lock**: wartet per `pg_try_advisory_lock` (Timeout konfigurierbar), führt ausstehende Migrationen in einer Transaktion aus und gibt den Lock frei (stirbt der Pod, wird er automatisch freigegeben). Wartende Replikate finden danach nichts mehr zu tun.
- `MISE_MIGRATIONS=auto|skip`: `auto` (Standard) läuft beim Start, bevor der Server Traffic annimmt (Readiness bleibt rot). Helm kann alternativ einen Pre-Install/Pre-Upgrade-Job nutzen und die App auf `skip` setzen. Beides gleichzeitig ist dank Lock sicher.
- PgBouncer im Transaction-Pooling unterstützt keine Session-Locks → optionale `DATABASE_MIGRATION_URL` (Direktverbindung), Fallback auf `DATABASE_URL`.
- Versionsschutz: Ist die Datenbank neuer als die App (nach Rollback), startet die App nicht, außer mit `MISE_ALLOW_OLDER_APP=true`.
- Migrationen folgen Expand/Contract, damit Rolling Updates mit der Vorversion kompatibel bleiben.
- Hintergrundjobs nutzen dasselbe Muster mit eigenen Lock-Schlüsseln → keine Valkey-Abhängigkeit für Leader-Election.
