# Mise – REST-API

Mise bietet eine REST-API unter `/api/v1`. Web-App, REST-API und MCP-Server nutzen dieselben Domain-Services und Berechtigungsprüfungen.

## OpenAPI-Dokument

Die vollständige Beschreibung aller Endpunkte liegt als **OpenAPI 3.1** unter:

```
https://<deine-mise-instanz>/api/v1/openapi.json
```

Das Dokument ist öffentlich (es enthält keine Instanzdaten) und kann z. B. in Swagger Editor, Insomnia, Bruno oder einem Client-Generator importiert werden. In der App ist es unter **Profil → Integrationen** verlinkt.

Es wird aus denselben Zod-Schemas erzeugt, mit denen der Server Anfragen validiert. Zusätzlich gilt:

- Ein Test schlägt fehl, wenn eine Route existiert, die nicht dokumentiert ist (oder umgekehrt), und validiert das Dokument gegen die OpenAPI-3.1-Spezifikation.
- Die Antwort-Schemas werden beim Typecheck gegen die tatsächlichen Rückgabetypen der Services geprüft.

Nicht enthalten sind der MCP-Endpunkt (`/mcp`, siehe [`MCP.md`](MCP.md)) und die OAuth-2.1-Protokollendpunkte (`/oauth/*`, `/.well-known/*`), die ihren jeweiligen RFCs folgen.

## Authentifizierung

- **Browser-Sitzung:** Cookie `mise_session` (über `POST /api/v1/auth/login`). Schreibende Anfragen mit Cookie müssen vom Mise-Origin kommen (CSRF-Schutz über den `Origin`-Header).
- **API-Token:** `Authorization: Bearer mise_pat_…`, erstellt unter **Profil → Integrationen**. Scopes: `recipes:read`, `recipes:write`, `cookbooks:read`, `cookbooks:write`, `shopping:write`, `profile:read`. Token-, Einladungs- und Passwortverwaltung sind nur mit Browser-Sitzung möglich.
- OAuth-Access-Tokens von MCP-Clients gelten nur für `/mcp`.

## Fehlerformat

Alle Fehler haben dieselbe Form:

```json
{
  "statusCode": 422,
  "statusMessage": "VALIDATION",
  "message": "Invalid input",
  "data": {
    "error": {
      "code": "VALIDATION",
      "message": "Invalid input",
      "issues": [{ "path": ["recipe", "title"], "code": "too_small", "message": "…" }]
    }
  }
}
```

Codes: `NOT_FOUND` (auch für Ressourcen ohne Leserecht), `FORBIDDEN`, `UNAUTHENTICATED`, `CONFLICT` (z. B. `reason: revision_mismatch`), `VALIDATION`, `RATE_LIMITED` (mit `Retry-After`), `REGISTRATION_CLOSED`, `INVALID_CREDENTIALS`.

## Beispiel

```bash
curl -s https://mise.example.com/api/v1/recipes?q=zimt \
  -H "Authorization: Bearer $MISE_TOKEN"

curl -s -X POST https://mise.example.com/api/v1/recipes \
  -H "Authorization: Bearer $MISE_TOKEN" -H "Content-Type: application/json" \
  -H "Idempotency-Key: import-2026-11-30-001" \
  -d '{"recipe": {"title": "Zimtschnecken", "ingredients": [], "steps": []}}'
```

Das JSON Schema des Rezeptdokuments liefert zusätzlich `GET /api/v1/schemas/recipe`.
