# AGENTS.md – Mise

Verbindliche Hinweise für alle KI-Agents (Claude Code, Codex, Cursor, …) und menschliche Mitwirkende.

## Produktspezifikation

Die vollständige, verbindliche Produktspezifikation steht in **[`docs/MASTERPROMPT.md`](docs/MASTERPROMPT.md)**.

- Lies sie vor jeder größeren Arbeit, mindestens die für die Aufgabe relevanten Abschnitte.
- Bei Konflikten gelten die Mise-spezifischen Anforderungen des Masterprompts vor allgemeinen Vorlagen.
- Änderungen am Masterprompt nur auf ausdrücklichen Wunsch des Projektinhabers.

## Arbeitsweise

- **Kleine, in sich geschlossene Commits:** Jede einzelne Änderung bzw. jedes Feature wird als eigener Commit festgehalten.
- **Sofort pushen:** Nach jedem Commit direkt ins Remote-Repository pushen, damit dort immer der neueste Stand liegt.
- Aussagekräftige Commit-Messages (Conventional Commits, z. B. `feat(recipes): …`, `fix(pwa): …`, `docs: …`, `chore: …`).
- Keine Tags erstellen oder pushen und keine Releases veröffentlichen, sofern nicht ausdrücklich beauftragt.
- Keine Secrets, Zugangsdaten oder `.env`-Dateien committen.
- Lizenz: PolyForm Strict 1.0.0 (`LICENSE.md`). Neue Abhängigkeiten müssen eine damit verträgliche, permissive Lizenz haben (z. B. MIT, Apache-2.0, BSD, ISC, OFL für Schriften); keine Copyleft-Abhängigkeiten (GPL/AGPL) ohne Rücksprache.
- Nur tatsächlich implementierte Funktionen dokumentieren; Status ehrlich in `docs/ROADMAP.md` pflegen.
- Keine funktionslosen Buttons oder simulierten Features als „fertig“ ausgeben.

## Subagents (Best Practice)

- Subagents für klar abgegrenzte, parallelisierbare Aufgaben einsetzen: breite Code-Recherche, Architektur-/Implementierungsplanung größerer Features, unabhängige Teilmodule, Reviews (Korrektheit, Sicherheit, Barrierefreiheit).
- Jedem Subagent einen eigenständigen Auftrag geben: Ziel, relevante Dateien, Abschnitte des Masterprompts, Definition of Done.
- Kleine, eng gekoppelte Änderungen direkt erledigen statt zu delegieren.
- Parallel arbeitende Subagents dürfen nicht dieselben Dateien bearbeiten (ggf. Worktree-Isolation nutzen).
- Ergebnisse von Subagents vor dem Commit prüfen.

## Technische Leitplanken (Kurzfassung, Details im Masterprompt)

- Nuxt + Vue 3 + TypeScript (strict), Nuxt UI, Tailwind CSS, Lucide Icons, Nitro
- PostgreSQL mit typsicherem ORM, Zod-Validierung, REST + OpenAPI, offizielles MCP SDK
- Modularer Monolith; REST-API, Web-App und MCP nutzen **dieselbe** Business-Logik und Berechtigungsprüfung
- Farben ausschließlich über semantische Design-Tokens; Themes: Light, Dark, System
- Node.js ≥ 22, pnpm mit Lockfile, Vitest, Playwright
