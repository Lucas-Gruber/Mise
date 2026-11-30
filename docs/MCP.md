# Mise – MCP-Server

Mise stellt einen **Remote-MCP-Server** bereit, über den ChatGPT oder andere autorisierte Agents strukturierte Rezepte direkt in Mise speichern können. Mise selbst benötigt dafür **keine KI-API** – die Analyse von Videos, Bildern oder Texten übernimmt der Agent.

## Endpunkt

|                   |                                                                               |
| ----------------- | ----------------------------------------------------------------------------- |
| URL               | `https://<deine-mise-domain>/mcp` (im Profil unter _Integrationen_ kopierbar) |
| Transport         | Streamable HTTP, zustandslos (jede Replik kann jede Anfrage bedienen)         |
| Authentifizierung | OAuth 2.1 (empfohlen, z. B. ChatGPT) **oder** persönlicher API-Token          |
| Rate Limit        | 120 Anfragen pro Minute und Benutzer (derzeit pro Instanz gezählt)            |

Für ChatGPT muss Mise über **HTTPS** öffentlich erreichbar sein. Setze dafür `MISE_PUBLIC_URL` auf die öffentliche Adresse (wichtig für die OAuth-Metadaten hinter einem Reverse Proxy) bzw. `MISE_TRUST_PROXY=true`, wenn `X-Forwarded-*`-Header ausgewertet werden sollen.

## Mit ChatGPT verbinden

1. In ChatGPT (Web) unter _Einstellungen → Plugins_ über **+** bzw. den Katalog **„Benutzerdefinierten MCP-Server hinzufügen“** wählen. Ob die Option angeboten wird, hängt von Tarif und Workspace-Richtlinien ab.
2. Name `Mise`, Verbindung **Server-URL** `https://<domain>/mcp`, Authentifizierung **OAuth** (nicht „OAuth oder keine Authentifizierung“ – Mise verlangt immer eine Anmeldung).
3. Unter _Erweiterte OAuth-Einstellungen_ als Registrierungsmethode **Dynamic Client Registration (DCR)** wählen; Client-ID und Secret bleiben leer. Der Hinweis „CIMD ist nicht verfügbar“ ist erwartet. Scopes wie vorgeschlagen lassen.
4. _Als Plugin erstellen_ → Anmeldung bei Mise → Einwilligungsseite („ChatGPT mit Mise verbinden?“) → _Erlauben_.
5. Der Zugriff lässt sich jederzeit im Profil unter _Integrationen → Verbundene Apps_ widerrufen.

Als Icon eignet sich `public/icons/pwa-512x512.png` aus diesem Repository (PNG, < 10 KB).

**Falls DCR nicht auswählbar ist:** Client manuell registrieren und die zurückgegebene `client_id` eintragen (Secret leer, Token-Endpunkt-Authentifizierung „none“); die Callback-URL zeigt ChatGPT im selben Dialog an:

```bash
curl -s -X POST https://<domain>/oauth/register -H "content-type: application/json" \
  -d '{"client_name":"ChatGPT","redirect_uris":["<Callback-URL aus ChatGPT>"],"token_endpoint_auth_method":"none"}'
```

Eigene MCP-Server stehen in ChatGPT mit allen Werkzeugen zur Verfügung, auch den schreibenden. Zusätzlich bietet Mise `search` und `fetch` im Format, das ChatGPT-Konnektoren für reine Lese-/Recherchezugriffe erwarten.

Typischer Ablauf danach: Video, Bild oder Rezeptbeschreibung an ChatGPT geben und z. B. „Speichere das Rezept in Mise im Kochbuch _Backen_“ schreiben.

## Mit API-Token (andere MCP-Clients, Skripte)

Im Profil unter _Integrationen → API-Tokens_ einen Token erstellen (wird nur einmal angezeigt) und als Header senden:

```
Authorization: Bearer mise_pat_…
```

Tokens haben Scopes (_Lesen und schreiben_ oder _Nur lesen_), können ablaufen und werden beim Widerruf sofort ungültig. Tokens lassen sich nur aus einer angemeldeten Browser-Sitzung verwalten.

## Tools

| Tool                                                                          | Art                    | Beschreibung                                                                                                   |
| ----------------------------------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `search`, `fetch`                                                             | lesend                 | Suche und Volltext eines Rezepts im Format, das ChatGPT-Konnektoren erwarten                                   |
| `get_recipe_schema`                                                           | lesend                 | JSON-Schema des Rezeptdokuments + Leitfaden für Agents                                                         |
| `validate_recipe`                                                             | lesend                 | Prüft ein Dokument ohne zu speichern (Fehler und Warnungen)                                                    |
| `create_recipe`                                                               | schreibend, idempotent | Speichert ein Rezept (standardmäßig als Entwurf, „zu prüfen“), optional direkt in ein Kochbuch                 |
| `get_recipe`                                                                  | lesend                 | Vollständiges Rezeptdokument inkl. `revision`                                                                  |
| `list_recipes`                                                                | lesend                 | Sichtbare Rezepte, paginiert                                                                                   |
| `search_recipes`                                                              | lesend                 | Volltext- und Tippfehler-tolerante Suche, Filter für Tags, Geräte, Zeit                                        |
| `update_recipe`                                                               | schreibend             | Teilupdate mit `expectedRevision` (Konflikterkennung)                                                          |
| `delete_recipe`                                                               | **destruktiv**         | Löscht ein eigenes Rezept                                                                                      |
| `list_cookbooks`, `search_cookbooks`, `get_cookbook`, `list_cookbook_recipes` | lesend                 | Kochbücher und deren Rezepte                                                                                   |
| `create_cookbook`, `update_cookbook`                                          | schreibend             | Kochbuch anlegen/ändern                                                                                        |
| `add_recipe_to_cookbook`                                                      | schreibend             | Rezept in ein Kochbuch legen (ohne Duplikat)                                                                   |
| `remove_recipe_from_cookbook`                                                 | **destruktiv**         | Rezept aus einem Kochbuch entfernen (Rezept bleibt erhalten)                                                   |
| `add_recipe_to_shopping_list`                                                 | schreibend             | Zutaten eines Rezepts (skaliert auf Portionen) auf die Einkaufsliste; kompatible Mengen werden zusammengefasst |
| `get_user_preferences`                                                        | lesend                 | Einheiten, Temperatur, bevorzugte Zubereitungsarten                                                            |
| `list_kitchen_equipment`                                                      | lesend                 | Küchengeräte des Benutzers                                                                                     |

**Noch nicht verfügbar:** `list_collections` (Kochbücher sind das Organisationsmodell; separate Sammlungen gibt es nicht).

Alle Tools nutzen dieselben Domain-Services und Berechtigungsprüfungen wie Web-App und REST-API. Fehler (z. B. Validierung, fehlende Rechte, Revisionskonflikt) werden als Tool-Fehler mit `error`, `message` und ggf. `issues` (Pfad + Meldung) zurückgegeben, damit der Agent sie korrigieren kann.

## Importqualität

- **Strukturiert:** Zutaten mit numerischen Mengen (inkl. Bereichen, „nach Geschmack“), Gruppen, Schritte mit Zutatenreferenzen und Teilmengen (`fraction`, `quantity`, `remaining`), Phasen, Varianten (z. B. Thermomix) mit Schritt-Overrides, Temperatur/Ofen/Geräte-Einstellungen, Timer, Hinweise (NOTE/TIP/IMPORTANT/WARNING/CAUTION), Quelle.
- **Herkunft von Angaben:** Importe über MCP erhalten automatisch `provenanceDefault: agent_added`, werden als **Entwurf** gespeichert und als **„zu prüfen“** markiert. Geschätzte (`estimated`) oder unbekannte (`unknown`) Angaben kann der Agent pro Feld kennzeichnen. In Mise erscheint ein Prüfhinweis, bis der Benutzer das Rezept als geprüft markiert.
- **Idempotenz:** `idempotencyKey` verhindert doppelte Rezepte bei Wiederholungen.
- **Duplikaterkennung:** gleicher Titel + Zutaten oder gleiche Quell-URL → Warnung (`duplicatePolicy: warn`), Überspringen (`skip`) oder bewusstes Anlegen (`create`).
- **Bilder:** Öffentlich erreichbare Bild-URLs (`images[].url`, `steps[].images[].url`) lädt Mise selbst herunter, verkleinert sie, entfernt Metadaten und speichert sie lokal bzw. in S3. Nicht ladbare URLs (z. B. private Adressen, zu groß > 15 MB, kein Bild, Zeitüberschreitung) werden mit der Warnung `image_url_not_imported` übersprungen. Pro Schreibvorgang werden höchstens 20 URLs geladen.

## OAuth-Details (für Client-Entwickler)

- Metadaten: `/.well-known/oauth-protected-resource` (auch `/mcp`-Suffix), `/.well-known/oauth-authorization-server`
- Endpunkte: `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke`
- Authorization Code + **PKCE S256 (Pflicht)**, Redirect-URIs nur HTTPS oder Loopback, exakter Abgleich
- `resource` (RFC 8707) muss – falls angegeben – `https://<domain>/mcp` sein; Access-Tokens sind daran gebunden und werden von der REST-API abgelehnt
- Access-Token 1 Stunde, Refresh-Token 30 Tage mit Rotation; Wiederverwendung eines rotierten Refresh-Tokens widerruft die gesamte Verbindung
- Scopes: `recipes:read`, `recipes:write`, `cookbooks:read`, `cookbooks:write`, `shopping:write`, `profile:read` (alle zusammen sind der Standard bei fehlender Angabe)
- Die OAuth-Autorisierung von MCP-Clients ist unabhängig von einer (optionalen) OIDC-Anmeldung.
