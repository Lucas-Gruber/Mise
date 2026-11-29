# Mise – konsolidierter Master-Prompt für Codex

Entwickle eine produktionsfähige, moderne, hochwertige und vollständig selbst hostbare Rezept-App namens **Mise** mit besonderem Fokus auf **mobile User Experience**, **iPhone-PWA**, **strukturierte Rezepte**, **Kochbücher**, **gemeinsame Nutzung** und **vollständige MCP-Integration**.

Mise soll sich wie ein **persönliches digitales Kochbuch** anfühlen – nicht wie ein typisches Self-Hosted-Admin-Dashboard und nicht wie eine nüchterne Datenbankverwaltung.

Die App soll insbesondere auf dem iPhone im PWA-Modus wie eine hochwertige native App wirken und Rezepte optisch und strukturell so aufbereiten, dass man wirklich gerne damit kocht und backt.

Der MCP-Server ist ein zentrales Kernfeature. Ziel ist, dass ChatGPT bzw. ein autorisierter Agent strukturierte Rezepte – insbesondere aus Videos, Bildern oder Beschreibungen – direkt in Mise speichern kann, **ohne dass Mise selbst eine kostenpflichtige KI-API benötigt**.

---

# 1. Projektidentität

- **App-Name:** Mise
- **Beschreibung:** Personal recipe library with collaborative cookbooks, structured recipes, PWA support and MCP integration
- **App-Typ:** Web-App / Progressive Web App
- **Primäre Zielplattform:** iPhone / iOS PWA
- **Weitere Zielplattformen:** Android, Tablet und Desktop-Browser
- **Initiale Sprachen:** Deutsch und Englisch
- **Self-hosted:** Ja
- **Separater Server:** Ja
- **Offline-Fokus:** Ja, für Rezepte, Kochmodus und sinnvolle Teilbereiche der Nutzung

Verwende ausschließlich die Projektidentität **Mise** für App-Titel, Branding, Icons, Paketnamen, lokale Einstellungen, Konfigurationsschlüssel und Dokumentation.

Übernimm keine Namen, IDs, Themes, App-Identitäten oder Server-Adressen aus anderen Projekten.

Falls Repository, GitHub-Owner, Domain oder öffentliche Release-URLs benötigt werden, ermittle sie aus der vorhandenen Projektstruktur oder behandle sie als konfigurierte Projektwerte. Erfinde keine falschen finalen Produktwerte.

---

# 2. Produktvision

Mise soll mehr sein als eine Rezeptverwaltung. Es soll eine App sein, in der Benutzer:

- ihre Rezepte schön verwalten,
- persönliche und gemeinsame **Kochbücher** erstellen,
- Rezepte hochwertig lesen und benutzen,
- Mengen flexibel anpassen,
- zwischen verschiedenen Zubereitungsarten wechseln,
- beim Kochen Schritt für Schritt unterstützt werden,
- Einkaufslisten daraus erzeugen,
- und Rezepte über ChatGPT und MCP komfortabel importieren können.

Die App soll sich anfühlen wie eine Mischung aus:

- hochwertigem digitalem Kochbuch,
- moderner iOS-Consumer-App,
- minimalistischer Editorial-Oberfläche,
- strukturierter ChatGPT-Rezeptdarstellung,
- praktischer Küchenhilfe für den Alltag.

---

# 3. Grundprinzipien

- Mobile-first, insbesondere iPhone / iOS
- Vollwertige Progressive Web App
- Modernes, konsistentes, hochwertiges UI/UX
- Intuitive Bedienung ohne Einarbeitung
- Strukturierte statt rein freitextbasierte Rezeptdaten
- Multi-User und gemeinsame Nutzung
- Kochbücher als primäres Organisationskonzept
- API-first
- Vollwertiger MCP-Server
- Keine verpflichtenden KI-API-Kosten
- Keine verpflichtenden Cloud-Dienste
- Vollständige Self-Hosting-Fähigkeit
- Keine unnötige Feature-Überladung
- Hohe Wartbarkeit und klare Architektur
- Produktqualität statt Prototyp

---

# 4. Technische Basis

Analysiere zuerst das vorhandene Repository, vorhandene Vorgaben und insbesondere eine eventuell vorhandene `AGENTS.md`.

Falls keine abweichende Architektur vorgegeben ist, verwende folgenden Stack:

- **Nuxt** in einer aktuellen stabilen, mit Nuxt UI und Nitro kompatiblen Version
- **Vue 3**
- **TypeScript** im Strict Mode
- **Composition API**
- **Nuxt UI**
- **Tailwind CSS**
- **Lucide Icons**
- **Nitro**
- **PostgreSQL**
- **typsichere ORM-Lösung**
- **Zod** oder vergleichbare schema-basierte Validierung
- **REST-API mit OpenAPI**
- **offizielles MCP SDK**
- **Local Storage oder S3-kompatibler Objektspeicher** für Medien, gleichwertig unterstützt
- **Valkey** für tatsächlich benötigte Cache- und verteilte Funktionen gemäß Abschnitt 30
- **Service Worker**
- **IndexedDB** für lokale Offline-Daten
- **Node.js 22 oder neuer**
- **pnpm mit Lockfile**; kein automatischer Wechsel auf einen fest eingetragenen pnpm-Manager
- **Vitest**
- **Playwright**

Verwende aktuelle stabile Versionen und prüfe relevante offizielle Dokumentationen vor der Implementierung.

Bevorzuge einen **modularen Monolithen** mit klaren internen Grenzen gegenüber unnötigen Microservices.

Trenne klar:

- UI-Komponenten
- Composables
- Business-Logik
- Datenbankzugriffe
- Validierung
- Authentifizierung
- Autorisierung
- Medienverwaltung
- REST-API
- MCP-Server
- Offline-Synchronisierung

**REST-API, Web-App und MCP-Server müssen dieselbe Business-Logik und dieselben Berechtigungsregeln verwenden.**

Die MCP-Integration darf **keine duplizierte Parallel-Logik** für Rezepte enthalten.

---

# 5. Designidentität und Themes

Mise erhält eine eigenständige visuelle Identität, die sich bewusst von technischen Tools und Admin-Dashboards abhebt.

Die App soll:

- warm,
- modern,
- elegant,
- persönlich,
- hochwertig,
- ruhig,
- editorial,
- iOS-inspiriert

wirken – ohne verspielt oder rustikal zu sein.

## Unterstützte Themes

Unterstütze ausschließlich:

- **Light**
- **Dark**
- **System**

Die Systemeinstellung ist beim ersten Start Standard.

## Light Theme – Warm Linen

Nutze warme, leicht cremefarbene Hintergründe, natürliche Grüntöne und dezente Terrakotta-Akzente.

Verwende als Grundlage:

- Background: `#F8F7F2`
- Surface: `#FFFFFF`
- Surface Muted: `#F0EFE8`
- Surface Elevated: `#FFFFFF`
- Primary: `#4F6F52`
- Primary Hover: `#405D43`
- On Primary: `#FFFFFF`
- Primary Subtle: `#E6EDE2`
- Secondary: `#B87553`
- Text Primary: `#242923`
- Text Secondary: `#5D665B`
- Text Muted: `#777C72`
- Border: `#E2E4DA`

Vermeide einen sterilen, reinweißen Eindruck.

## Dark Theme – Deep Olive

Nutze tiefe, beinahe schwarze Hintergründe mit subtilem Olivton und ruhige dunkle Oberflächen.

Verwende als Grundlage:

- Background: `#171B18`
- Surface: `#222823`
- Surface Muted: `#2A312B`
- Surface Elevated: `#303831`
- Primary: `#A4BC91`
- Primary Hover: `#B5C9A5`
- On Primary: `#192419`
- Primary Subtle: `#2D3B2E`
- Secondary: `#D49A7B`
- Text Primary: `#F1F1E9`
- Text Secondary: `#C2C9BE`
- Text Muted: `#9DA69B`
- Border: `#384138`

Der Dark Mode soll angenehm dunkel sein, ohne dass sämtliche Flächen vollständig schwarz werden.

## Semantische Farben

Definiere semantische Tokens für:

- Hintergrund
- Oberflächen
- erhöhte Oberflächen
- primären Text
- sekundären Text
- gedämpften Text
- Rahmen
- Fokus
- Auswahl
- Hover
- deaktivierte Zustände
- Erfolg
- Info
- Warnung
- Fehler
- Timer-Zustände
- Markdown-Alerts

Markdown-Alerts erhalten harmonische semantische Farben:

- NOTE: gedämpftes Blau
- TIP: natürliches Grün
- IMPORTANT: dezentes Violett
- WARNING: warmes Bernstein
- CAUTION: gedämpftes Rot

## Typografie

Nutze lokal eingebundene Schriftarten:

- **Inter Variable** für UI, Fließtexte, Zutaten, Mengenangaben
- **Lora Variable** für ausgewählte Rezeptüberschriften und Editorial-Elemente
- **JetBrains Mono Variable** nur für technische Informationen und Entwickler-/Systemtexte

Keine externen Font-CDNs.

Liefere Lizenzdateien mit.

Lora soll Mise subtilen Kochbuchcharakter geben, aber nicht für Formulare oder die gesamte Navigation verwendet werden.

## Schriftgrößen

Biete globale Basisschriftgrößen:

- XS = 12 px
- SM = 13 px
- MD = 14 px
- LG = 16 px
- XL = 18 px

MD ist Standard.

Verwende `rem`-basierte Skalierung.

Unabhängig davon müssen Eingabefelder, Interaktionsflächen und Touch-Ziele auf dem iPhone gut benutzbar bleiben.

## Komponentenstil

- dezente Rundungen
- zurückhaltende Schatten
- klare Trennlinien
- großzügige, aber effiziente Abstände
- hochwertige Rezeptbilder
- klare typografische Hierarchie
- wenig visuelle Unruhe
- keine überladene Card-Flut
- keine grellen Farben
- keine unnötigen Farbverläufe
- keine Glassmorphism-Basis
- keine generische Dashboard-Optik

Die Rezeptansicht soll primär durch **Typografie, Rhythmus, Gruppenbildung und Weißraum** strukturiert werden.

## Theme-Implementierung

Implementiere sämtliche Farben ausschließlich über semantische Design-Tokens und Theme-Konfiguration.

Keine verstreuten festen Farben in Komponenten.

Theme-Wechsel muss sofort funktionieren, ohne Verlust von:

- Formulareingaben
- Scrollposition
- Timern
- Kochfortschritt
- aktiven Zuständen

Verhindere sichtbares falsches Theme beim initialen Laden.

Prüfe Kontraste auf **WCAG 2.2 AA**.

---

# 6. Branding und App-Icons

Entwickle ein minimalistisches, hochwertiges Branding für Mise.

Bevorzuge:

- einen kleingeschriebenen Wordmark **„mise.“**
- ein reduziertes, markantes App-Symbol
- subtile visuelle Anspielung auf Küche, Zutaten oder Rezeptorganisation
- keine generische Kochmütze
- keine gekreuzten Bestecke als Standardlösung
- keine überverspielte Illustration

Das Branding muss funktionieren:

- im Light Theme
- im Dark Theme
- als kleines iPhone-Homescreen-Icon
- als PWA-Icon
- als Favicon
- in Settings / Programminfo
- in Login-/Willkommensansichten

## Icons

Liefere alle notwendigen App-Icons in den benötigten Größen für PWA und Apple-Geräte, einschließlich sinnvoller Größen für:

- Manifest-Icons
- Maskable Icons
- Apple Touch Icons
- Favicons
- Social Preview / Branding, sofern sinnvoll

Sorge dafür, dass die Icons scharf, konsistent und mit ausreichendem Innenabstand gestaltet sind.

---

# 7. Responsive Layout und Navigation

## Mobile

Das iPhone ist die primäre Zielplattform.

Implementiere:

- Mobile Bottom Navigation
- Safe-Area-Support
- große Touch-Flächen
- gute Einhandbedienung
- iOS-artige Bottom Sheets
- stabile Scrollpositionen
- sinnvolle Keyboard-Behandlung
- keine Hover-Abhängigkeit

Empfohlene Hauptnavigation:

- Start
- Kochbücher
- Rezepte
- Einkaufsliste
- Profil

Das Erstellen von Rezepten und Kochbüchern muss schnell erreichbar sein.

## Tablet und Desktop

Desktop ist nicht primär, aber soll hochwertig und sinnvoll nutzbar sein.

Nutze den verfügbaren Platz für:

- größere Bibliotheksansichten
- mehrspaltige Layouts
- bessere Übersichten
- komfortable Editor-Flächen
- sinnvolle Zweispaltenansichten bei Rezepten

Desktop soll nicht bloß eine gestreckte Mobilansicht sein.

---

# 8. Progressive Web App

Die PWA ist ein First-Class-Feature.

Implementiere:

- installierbare PWA
- Standalone-Modus
- Web App Manifest
- stabile Manifest-ID
- Apple Touch Icon
- Maskable Icons
- Service Worker
- Offline-Fallback
- sinnvolle Caching-Strategie
- lokale Offline-Daten
- Wiederherstellung aktiver Zustände
- performante Navigation
- Wake Lock, sofern unterstützt
- verständliche Installationshinweise auf iPhone, sofern sinnvoll

Berücksichtige reale Safari- und iOS-PWA-Einschränkungen.

Täusche keine Betriebssystemfunktionen vor, die nicht zuverlässig verfügbar sind.

## Offline

Offline bzw. bei instabiler Verbindung sollen mindestens funktionieren:

- Anzeige gespeicherter bzw. synchronisierter Rezepte
- Anzeige gespeicherter Kochbücher
- Kochmodus für vorhandene Inhalte
- Zutaten-Checklisten
- lokale Timer-Wiederherstellung
- Einkaufsliste in sinnvollem Umfang
- Wiederaufnahme laufender Kochvorgänge
- spätere Synchronisierung unterstützter Änderungen

Offline-Daten müssen sauber nach Benutzer und Server getrennt bleiben.

Bei Abmeldung dürfen keine privaten Inhalte versehentlich für andere Nutzer sichtbar bleiben.

---

# 9. Benutzerverwaltung

Implementiere vollständiges Multi-User-System.

Unterstütze:

- Registrierung und Login
- optionale Einladungen
- Benutzerprofile
- Passwortverwaltung
- sichere Sessions
- persönliche Einstellungen
- optionale OIDC-Integration gemäß Abschnitt 30.5; lokale Anmeldung ohne externen Identity Provider muss möglich sein
- API-Zugänge
- MCP-Zugänge
- Zugangsverwaltung und Widerruf

Rollen mindestens:

- Server-Administrator
- normaler Benutzer
- Eigentümer gemeinsamer Inhalte
- Mitglied
- Viewer / Editor für geteilte Inhalte, wo sinnvoll

Berechtigungen müssen serverseitig geprüft werden.

---

# 10. Kochbücher – zentrales Organisationskonzept

**Kochbücher sind ein Kernfeature von Mise und das primäre Organisationsmodell.**

Sie ersetzen nicht komplett Kategorien oder Tags, sind aber die wichtigste inhaltliche Struktur für Benutzer.

Ein Benutzer kann beliebig viele **persönliche** und **gemeinsame** Kochbücher anlegen.

## Kochbuchdaten

Jedes Kochbuch unterstützt:

- Name
- optionale Beschreibung
- Coverbild
- Eigentümer
- Mitglieder
- Sichtbarkeit
- Erstellungsdatum
- Änderungsdatum
- individuelle Sortierung der enthaltenen Rezepte
- optionale Kapitel / Unterteilungen
- optionalen Untertitel

Beispiele:

- Unsere Lieblingsrezepte
- Familienrezepte
- Weihnachtsbäckerei
- Schnelle Feierabendküche
- Kuchen & Desserts

## Beziehung zu Rezepten

- Ein Rezept kann in mehreren Kochbüchern liegen.
- Rezepte dürfen dafür nicht dupliziert werden.
- Persönliche Metadaten wie Favoriten oder Notizen bleiben privat.
- Gemeinsame Inhalte werden gemeinsam nutzbar.

## Rechte

Unterstütze mindestens:

- Owner
- Editor
- Viewer

## Darstellung der Kochbücher

Die Kochbücher sollen **wirklich wie Bücher wirken**, nicht wie normale Ordner oder generische Karten.

Gestalte sie optisch eher wie eine **hochwertige digitale Kochbuchbibliothek**:

- Buchartige Coverdarstellung
- sichtbarer „Buchcharakter“ mit echter Buchanmutung
- sichtbarer, schmaler Buchrücken, dezente Buchfalz und angedeuteter Seitenblock; verwende eine zurückhaltende räumliche Tiefe wie bei einem echten Hardcover
- hochformatige Cover mit konsistenten Buchproportionen, beispielsweise 3:4 oder 2:3
- Titel und optionaler Untertitel können direkt auf dem Buchcover typografisch gestaltet werden; bei fehlendem Bild ein hochwertiges, typografisches Cover statt einer leeren Card
- hochwertige Coverbilder
- optional Titel, Untertitel und Rezeptanzahl
- ruhige Editorial-Typografie
- Bibliotheksgefühl statt Dateimanager-Gefühl

Die Bücher sollen auf mobilen Geräten kompakt und hochwertig wirken und auf größeren Bildschirmen wie eine kleine persönliche Kochbuchsammlung aussehen.

Vermeide dabei Kitsch oder übertriebene 3D-Effekte. Die Buchwirkung soll stilvoll, modern und dezent sein.

## Gemeinsame Kochbücher

Gemeinsame Kochbücher sollen von mehreren Benutzern erstellt und gepflegt werden können.

Unterstütze:

- gemeinsames Anlegen
- Teilen mit Benutzern
- Mitgliederverwaltung
- Rollen
- gemeinsames Bearbeiten
- gemeinsame Nutzung enthaltener Rezepte

Private Notizen, persönliche Favoriten und persönliche Bewertungen bleiben privat, auch wenn das Rezept in einem gemeinsamen Kochbuch liegt.

---

# 11. Startseite

Die Startseite soll persönlich, einladend und nützlich sein.

Mögliche Inhalte:

- zuletzt geöffnete Kochbücher
- zuletzt genutzte Rezepte
- zuletzt gekochte Rezepte
- Favoriten
- eigene Kochbücher
- gemeinsame Kochbücher
- Entwürfe
- Schnellzugriff auf Import
- Suchfeld
- „Weitermachen“, wenn ein Kochvorgang aktiv ist

Vermeide leere, aufgeblasene Dashboard-Widgets.

---

# 12. Rezeptverwaltung

Rezepte müssen vollständig **strukturiert** gespeichert werden.

Nicht bloß großer Markdown-Text.

## Rezeptdaten

Mindestens:

- Titel
- Beschreibung
- Titelbild
- weitere Bilder
- Portionen oder Stückzahl
- Schwierigkeitsgrad
- Vorbereitungszeit
- Kochzeit
- Backzeit
- Ruhezeit
- Kühlzeit
- Gesamtzeit
- Kategorien
- Tags
- Kochbücher
- Zutaten
- Zutatengruppen
- Zubereitungsphasen
- Zubereitungsschritte
- Küchengeräte
- alternative Zubereitungsarten
- Hinweise
- Tipps
- Warnungen
- Nährwerte
- Quellenangabe
- Original-URL
- Aufbewahrung
- Haltbarkeit
- persönliche Notizen
- Bewertung
- Favoriten
- Entwurfsstatus
- Autor / Herkunft

Optionale Informationen werden nur angezeigt, wenn sie vorhanden sind.

Rezepte müssen einfach:

- erstellt
- bearbeitet
- dupliziert
- geteilt
- gelöscht
- importiert

werden können.

---

# 13. Rezeptdetailansicht

Die Rezeptdetailansicht ist eine der wichtigsten Oberflächen überhaupt.

Sie soll sich optisch an hochwertigen, gut aufbereiteten ChatGPT-Rezepten orientieren – kombiniert mit professionellem App-Design.

## Bereiche

Unterstütze mindestens:

- attraktives Titelbild
- Rezeptname
- kurze Beschreibung
- kompakte Metadaten
- Portionsauswahl
- gruppierte Zutaten
- Zubereitungsschritte
- Hinweise
- Geräteinfos
- Temperatur- und Zeitangaben
- alternative Zubereitungen
- persönliche Notizen
- Zugehörige Kochbücher

Die normale Rezeptansicht muss bereits hervorragend benutzbar sein.

Ein separater Kochmodus ist **Ergänzung**, nicht Voraussetzung.

---

# 14. Zutaten und Mengenangaben

Die Darstellung von Mengen ist ein zentrales Qualitätsmerkmal von Mise.

Beispiele:

- **250 g** Mehl
- **125 g** Butter
- **100 ml** Milch
- **½ TL** Salz
- **2 Stück** Eier
- **100–150 g** Schokolade
- **Nach Geschmack** Pfeffer

## Anforderungen

- visuell hervorgehobene Mengenangaben
- saubere Darstellung von Brüchen
- metrische und imperiale Einheiten
- lokalisierte Zahlenformate
- automatische Portionsskalierung
- Mengenbereiche
- unbestimmte Mengen
- optionale Zutaten
- alternative Zutaten
- Zutatengruppen
- abhakbare Zutaten
- Übergabe an Einkaufsliste

## Datenmodell

Speichere Mengen strukturiert und numerisch:

- Wert
- Unter-/Obergrenze
- Einheit
- Darstellungstext
- Skalierungsverhalten
- Zutatenreferenz

Nicht sinnvoll skalierbare Angaben müssen korrekt behandelt werden.

Backzeiten, Temperaturen oder Gerätestufen dürfen nicht blind mit skaliert werden.

---

# 15. Schritt-für-Schritt-Zubereitung

Jeder Zubereitungsschritt ist eine strukturierte Einheit.

Ein Schritt kann enthalten:

- Nummer
- Titel
- Beschreibung
- zugehörige Zutaten
- Teilmengen
- Dauer
- Timer
- Temperatur
- Gerät
- Aufsatz
- Geschwindigkeitsstufe
- Bilder
- Hinweise
- alternative Zubereitung

Zutatenmengen in Schritten müssen mit den Rezeptzutaten verknüpft sein und sich bei Portionsänderungen entsprechend anpassen.

Benutzer sollen beim Kochen nicht ständig zwischen Zutatenliste und Anleitung springen müssen.

---

# 16. Zubereitungsphasen

Unterstütze optional Phasen wie:

- Vorbereitung
- Teig
- Ruhezeit
- Formen
- Backen
- Abkühlen
- Dekorieren
- Servieren

Einfache Rezepte benötigen keine künstliche Phasengliederung.

---

# 17. Hinweise und Markdown-Alerts

Unterstütze sichere Markdown-Darstellung in sinnvollem Umfang.

Unterstützte Struktur:

- Absätze
- Hervorhebungen
- Fett
- Kursiv
- Listen
- Links
- Überschriften

Unterstütze außerdem GitHub-/ChatGPT-artige Alerts:

- NOTE
- TIP
- IMPORTANT
- WARNING
- CAUTION

Darstellung als dezente, hochwertige Banner mit passendem Lucide-Icon.

Diese Hinweise müssen möglich sein auf:

- Rezept-Ebene
- Phasen-Ebene
- Schritt-Ebene

Verwende strukturierte Daten intern, ermögliche aber Import/Export entsprechender Markdown-Alert-Syntax.

---

# 18. Küchengeräte und alternative Zubereitung

Ein Rezept kann mehrere Zubereitungsarten unterstützen, ohne dass mehrere separate Rezepte nötig sind.

Beispiele:

- manuell
- Küchenmaschine
- Thermomix
- Monsieur Cuisine
- Handmixer
- Airfryer
- Backofen
- Herd

Unterstütze für Geräteangaben u. a.:

- Aufsatz
- Stufe
- Temperatur
- Dauer
- Zubehör
- Hinweise

Benutzer können eigene Küchengeräte im Profil hinterlegen.

Die App soll bevorzugt passende Varianten anzeigen, wenn vorhanden.

Nicht vorhandene Angaben dürfen nicht erfunden werden.

---

# 19. Ofen- und Temperaturangaben

Strukturierte Unterstützung für:

- Ober-/Unterhitze
- Umluft
- Heißluft
- Grill
- Airfryer
- Temperatur
- Temperaturbereiche
- Vorheizen
- Einschubhöhe
- Backzeit
- Ruhezeit
- Abkühlzeit

Kompakte, schnell erfassbare Darstellung.

Unterstütze Celsius und Fahrenheit.

---

# 20. Koch- und Backmodus

Implementiere einen optionalen Kochmodus.

Funktionen:

- große, gut lesbare Darstellung
- Schritt-für-Schritt-Navigation
- Fortschritt
- Zutaten des aktuellen Schritts
- direkte Timer
- mehrere Timer
- Temperatur- und Geräteeinstellungen
- Hinweise
- Abhakbarkeit
- Wiederaufnahme
- Wake Lock, sofern unterstützt
- schneller Wechsel zurück zur Rezeptansicht
- Offline-Nutzung

Der Modus soll einfach mit schmutzigen Händen bedienbar sein.

## Timer

Timer müssen robust und wiederherstellbar sein.

Unterstütze:

- mehrere parallele Timer
- Namen
- Start/Pause/Fortsetzen/Abbrechen
- Wiederherstellung nach Reload / App-Wechsel
- lokale Persistenz
- realistische Behandlung iOS-Einschränkungen

Versprich keine nicht zuverlässig möglichen Hintergrund-Benachrichtigungen.

---

# 21. Suche und Organisation

Unterstütze schnelle Suche nach:

- Volltext
- Titel
- Zutaten
- Kategorien
- Tags
- Kochbüchern
- Favoriten
- Küchengeräten
- Zeiten
- Bewertungen

Benutzer sollen zusätzlich eigene Kategorien, Tags und Kochbücher nutzen können.

Kochbücher bleiben das primäre inhaltliche Organisationsmodell.

---

# 22. Einkaufsliste

Implementiere eine integrierte Einkaufsliste.

Unterstütze:

- Übernahme aus einem oder mehreren Rezepten
- Berücksichtigung von Portionsgrößen
- Zusammenfassung kompatibler Zutaten
- Umrechnung kompatibler Einheiten
- manuelle Einträge
- Abhaken
- Gruppierung nach Kategorien
- gemeinsame Listen
- Synchronisierung
- Offline-Änderungen

Die Einkaufsliste soll mobil extrem schnell und einfach benutzbar sein.

---

# 23. Rezeptimport

Unterstütze Import über:

- manuelle Eingabe
- JSON
- Markdown
- Rezept-URLs mit Schema.org-Daten
- REST-API
- MCP

Quellen wie TikTok, Instagram, YouTube etc. sollen als **Quelle** gespeichert werden können.

Die App selbst muss **keine kostenpflichtige Video-KI-Analyse** enthalten.

---

# 24. MCP-Server – Kernfunktion

Der MCP-Server ist ein First-Class-Feature.

## Zielworkflow

1. Benutzer stellt ChatGPT Video, Bilder oder Rezeptbeschreibung zur Verfügung.
2. ChatGPT analysiert die Inhalte.
3. ChatGPT erstellt daraus ein strukturiertes Rezept.
4. Ein autorisierter Agent ruft die MCP-Tools von Mise auf.
5. Das Rezept wird gespeichert.
6. Es erscheint in der Rezeptbibliothek bzw. im passenden Kochbuch.
7. Benutzer kann es prüfen, bearbeiten und nutzen.

Mise selbst benötigt dafür **keine eigene kostenpflichtige KI-API**.

## MCP-Transport

Implementiere einen standardkonformen Remote-MCP-Server mit Streamable HTTP.

Berücksichtige:

- aktuelle Spezifikation
- Kompatibilität mit ChatGPT
- Authentifizierung
- OAuth / aktuelle MCP-Anforderungen
- Benutzerzuordnung
- Berechtigungen
- Tool-Schemas
- verständliche Fehler
- Rate Limiting
- Audit Logging
- sichere HTTPS-Bereitstellung

## MCP-Tools

Mindestens:

- `get_recipe_schema`
- `validate_recipe`
- `create_recipe`
- `get_recipe`
- `list_recipes`
- `search_recipes`
- `update_recipe`
- `delete_recipe`
- `list_cookbooks`
- `get_cookbook`
- `create_cookbook`
- `update_cookbook`
- `search_cookbooks`
- `add_recipe_to_cookbook`
- `remove_recipe_from_cookbook`
- `list_cookbook_recipes`
- `list_collections` (optional zusätzlich zu Kochbüchern, falls sinnvoll)
- `add_recipe_to_shopping_list`
- `get_user_preferences`
- `list_kitchen_equipment`

Kennzeichne schreibende und destruktive Tools korrekt.

## Importqualität

Der MCP-Import muss unterstützen:

- strukturierte Zutaten
- Zutatengruppen
- Teilmengen
- skalierbare Mengen
- Schrittreferenzen
- Geräteinfos
- Thermomix-Angaben
- alternative Zubereitungen
- Temperaturangaben
- Timer
- Markdown-Alerts
- Bilder, sofern verfügbar
- Quellenangaben
- Entwurfsstatus

Unterscheide zwischen:

- bestätigten Informationen
- Ergänzungen des Agenten
- geschätzten Angaben
- unbekannten Angaben

Fehlende Informationen dürfen nicht als sicher dargestellt werden.

Unterstütze, wenn sinnvoll:

- Idempotency Keys
- Duplikaterkennung
- Teilupdates
- Konflikterkennung

---

# 25. REST-API

Implementiere eine dokumentierte REST-API mit OpenAPI.

Bereiche u. a.:

- Benutzer
- Authentifizierung
- Kochbücher
- Rezepte
- Kategorien
- Tags
- Favoriten
- Notizen
- Einkaufslisten
- Medien
- Einstellungen
- Integrationen

Nutze konsistente Fehlerformate, saubere Validierung, Paginierung und serverseitige Rechteprüfung.

---

# 26. Medienverwaltung

Unterstütze:

- Upload von Coverbildern für Kochbücher
- Upload von Rezeptbildern
- Upload von Schrittbildern
- Bildaustausch und Löschen
- responsive Ausspielung
- Komprimierung
- Lazy Loading
- sichere Verarbeitung

Unterstütze Local Storage und externen S3-kompatiblen Objektspeicher als gleichwertige, produktiv nutzbare Alternativen gemäß Abschnitt 30.4. Verwende eine gemeinsame Storage-Abstraktion und einheitliche Berechtigungen für sämtliche Medien.

---

# 27. Einstellungen

Unterstütze mindestens:

## Darstellung
- Theme
- Light/Dark/System
- Schriftgröße
- reduzierte Animationen
- bevorzugte Ansichtsarten

## Sprache und Einheiten
- Deutsch
- Englisch
- metrisch / imperial
- Celsius / Fahrenheit

## Profil
- Anzeigename
- Profilbild
- Passwort
- Sessions
- Identitätsanbieter

## Küche
- Geräte
- bevorzugte Zubereitungsarten
- Portionspräferenzen

## Kochbücher
- Mitgliederverwaltung
- Einladungen
- Rollen
- Verwaltung geteilter Inhalte

## Integrationen
- MCP
- API-Zugänge
- autorisierte Clients
- Widerruf

## Offline & Speicher
- gespeicherte Inhalte
- Sync-Status
- Cache-Verwaltung

## Updates
- aktuelle Frontend-Version
- Server-Version
- PWA-Update-Hinweis

## Programminfo
- App-Name
- Icon
- Version
- Beschreibung
- Projekt-Links
- Lizenzinformationen
- Drittanbieterinformationen

---

# 28. Internationalisierung

Internationalisierung von Anfang an:

- Deutsch
- Englisch
- Systemsprache
- lokalisierte Datums- und Zahlenformate
- lokalisierte Einheiten

Die Sprache der UI ist unabhängig von der Sprache eines Rezepts.

---

# 29. PWA-Update-Flow

Implementiere einen korrekten PWA-Update-Mechanismus.

Wenn eine neue Frontend-Version verfügbar ist:

1. Erkenne wartenden Service Worker
2. Zeige dezenten Hinweis
3. Aktualisierung nur nach expliziter Bestätigung
4. Berücksichtige ungespeicherte Änderungen
5. Berücksichtige aktive Timer
6. Berücksichtige aktiven Kochmodus
7. Berücksichtige offene Synchronisierung
8. Speichere wiederherstellbaren Zustand
9. Führe Reload kontrolliert aus
10. Stelle Zustand wieder her

Keine überraschenden Reloads.

Frontend-Update und Server-Update sind klar getrennt.

---

# 30. Self-Hosting und Deployment

Mise muss vollständig selbst hostbar sein und sowohl kleine Einzelinstallationen als auch produktive Kubernetes-Umgebungen unterstützen.

Sämtliche Infrastrukturkomponenten müssen flexibel konfigurierbar sein. Betreiber dürfen nicht gezwungen werden, zusätzliche Instanzen bereits vorhandener Dienste zu betreiben.

## 30.1 Unterstützte Deployment-Methoden

- Docker.
- Docker Compose.
- Kubernetes.
- Helm.
- Rancher über Apps & Marketplace.
- Betrieb hinter einem Reverse Proxy.
- HTTPS über einen externen Reverse Proxy oder Kubernetes Ingress.

Keine verpflichtenden Cloud-Dienste oder externen SaaS-Abhängigkeiten.

## 30.2 PostgreSQL

PostgreSQL ist die zentrale Datenbank von Mise.

Unterstütze zwei Betriebsarten:

- **Built-in:** Eine mitgelieferte PostgreSQL-Instanz für eigenständige Installationen.
- **External:** Verwendung einer bereits vorhandenen PostgreSQL-Datenbank oder eines extern verwalteten PostgreSQL-Clusters.

Die interne PostgreSQL-Instanz muss vollständig deaktivierbar sein.

Bei einer externen Datenbank darf keine zusätzliche interne PostgreSQL-Instanz gestartet werden.

Unterstütze:

- Host und Port.
- Datenbankname.
- Benutzername.
- Passwort.
- Vollständige Connection-URL.
- TLS-/SSL-Konfiguration.
- Vorhandene Kubernetes-Secrets.
- Konfigurierbare Connection-Pool-Einstellungen.
- Persistente Volumes bei interner Datenbank.
- Konfigurierbare StorageClass.
- Ressourcenanforderungen und Limits.

Die Anwendung muss mit extern verwalteten PostgreSQL-Clustern, beispielsweise CloudNativePG, kompatibel sein.

Verwende eine gemeinsame PostgreSQL-Verbindungsadresse. Getrennte Read- und Write-URLs dürfen nicht zwingend erforderlich sein.

Datenbankmigrationen müssen auch bei mehreren Mise-Replikaten zuverlässig und ohne konkurrierende Ausführung funktionieren.

## 30.3 Valkey

Unterstütze Valkey für Anwendungsbereiche, in denen ein gemeinsamer Cache oder verteilter Zustand sinnvoll ist.

Beispielsweise:

- Caching.
- Rate Limiting.
- Verteilte Sperren.
- Hintergrundaufgaben.
- Session-Verwaltung, sofern architektonisch sinnvoll.
- Ereignisverteilung zwischen Replikaten.

Unterstütze folgende Betriebsarten:

- **Built-in:** Mitgelieferte Valkey-Instanz.
- **External:** Verwendung einer vorhandenen Valkey-Instanz.
- **Disabled:** Betrieb ohne Valkey, sofern die gewählte Anwendungskonfiguration dies zuverlässig unterstützt.

Implementiere keine funktionslosen Valkey-Integrationen ausschließlich zur Erfüllung dieser Anforderung.

Falls bestimmte Betriebsarten, insbesondere mehrere Mise-Replikate, Valkey zwingend benötigen, muss dies ausdrücklich dokumentiert und bei der Konfigurationsvalidierung berücksichtigt werden.

Unterstütze:

- Host und Port.
- Connection-URL.
- Authentifizierung.
- ACL-Benutzer, sofern unterstützt.
- TLS.
- Vorhandene Kubernetes-Secrets.
- Optionale Persistenz.
- StorageClass.
- Ressourcenanforderungen und Limits.

Verwende bevorzugt Valkey statt einer zwingenden Redis-Abhängigkeit.

## 30.4 Medien- und Dateispeicher

Implementiere eine gemeinsame Storage-Abstraktion für sämtliche dauerhaft gespeicherten Dateien.

Unterstütze gleichwertig zwei Storage-Backends:

### Local Storage

Persistente Speicherung im lokalen Dateisystem des Servers.

Unterstütze:

- Konfigurierbaren Speicherpfad.
- Docker Volumes.
- Kubernetes PersistentVolumeClaims.
- Vorhandene PersistentVolumeClaims.
- Konfigurierbare StorageClass.
- Konfigurierbare Speichergröße.
- Konfigurierbaren Access Mode.
- Backup und Restore.
- Sichere Dateizugriffe.

Local Storage muss eine vollwertige und produktiv nutzbare Alternative zu S3 sein.

Ein S3-kompatibler Objektspeicher darf nicht zwingend erforderlich sein.

Bei mehreren Mise-Replikaten muss entweder ein geeignetes gemeinsam nutzbares Dateisystem verwendet oder auf S3 zurückgegriffen werden.

Unabhängige lokale Dateisysteme einzelner Pods dürfen nicht zu inkonsistenten Medienbeständen führen.

### S3-kompatibler Storage

Unterstütze externe S3-kompatible Objektspeicher.

Beispielsweise:

- Amazon S3.
- MinIO.
- Garage.
- Ceph Object Gateway.
- Andere kompatible S3-Dienste.

Unterstütze folgende Konfiguration:

- Endpoint.
- Region.
- Bucket.
- Access Key ID.
- Secret Access Key.
- Optionaler Prefix.
- Path-Style- und Virtual-Hosted-Style-Zugriffe.
- TLS.
- Vorhandene Kubernetes-Secrets.
- Zeitlich begrenzte signierte URLs, sofern sinnvoll.

Ein eingebauter S3-Dienst ist nicht erforderlich.

### Gemeinsame Anforderungen

Beide Storage-Backends müssen sämtliche Medienarten unterstützen:

- Rezeptbilder.
- Kochbuchcover.
- Bilder einzelner Zubereitungsschritte.
- Profilbilder.
- Vorschaubilder.
- Weitere unterstützte Dateianhänge.

Die Rezept- und Anwendungslogik darf nicht direkt vom verwendeten Storage-Backend abhängig sein.

Speichere stabile interne Medienreferenzen statt fest eingetragener öffentlicher Storage-URLs.

Private Medien müssen unabhängig vom verwendeten Backend denselben Berechtigungsregeln unterliegen.

Dokumentiere einen sicheren Migrationsweg zwischen Local Storage und S3.

## 30.5 Authentifizierung und optionales SSO

Mise muss ohne externen Identity Provider vollständig nutzbar sein.

Unterstütze:

- Lokale Benutzerkonten.
- Benutzername beziehungsweise E-Mail und Passwort.
- Sichere Sessions.
- Einladungen.
- Optionale öffentliche Registrierung.
- Optionale Single-Sign-On-Integration über OpenID Connect.

OIDC ist optional und standardmäßig deaktiviert.

Unterstütze standardkonforme Identity Provider, insbesondere:

- Authentik.
- Keycloak.
- Zitadel.
- Authelia.
- Andere standardkonforme OIDC-Provider.

Unterstütze folgende Konfiguration:

- Aktivierung und Deaktivierung von OIDC.
- Issuer URL.
- Client ID.
- Client Secret.
- Scopes.
- Discovery über OpenID-Configuration.
- Konfigurierbare Claim-Zuordnung.
- Anzeigename des Login-Providers.
- Automatische Benutzerbereitstellung, sofern aktiviert.
- Sichere Verknüpfung bestehender Benutzerkonten.
- Konfigurierbare Gruppen- und Rollen-Zuordnung.
- Optionales Deaktivieren lokaler Anmeldungen.

Verknüpfe Benutzerkonten anhand stabiler Provider-Identitäten und nicht ausschließlich anhand unbestätigter E-Mail-Adressen.

OIDC-Anmeldung und die OAuth-Autorisierung externer MCP-Clients sind als getrennte, sauber integrierte Sicherheitsbereiche zu betrachten.

Die Nutzung des MCP-Servers darf keinen externen OIDC-Provider voraussetzen.

Verhindere, dass Betreiber sich durch fehlerhafte SSO-Konfiguration vollständig aus der Anwendung aussperren. Dokumentiere einen sicheren administrativen Wiederherstellungsweg.

## 30.6 Docker

Erstelle einen mehrstufigen, produktionsoptimierten Docker-Build.

Anforderungen:

- Kleine Runtime-Images.
- Non-Root-Ausführung.
- Keine Entwicklungsabhängigkeiten im produktiven Image.
- Graceful Shutdown.
- Healthchecks.
- Konfiguration über Umgebungsvariablen und Secrets.
- Unterstützung für linux/amd64 und linux/arm64.
- Keine fest eingebauten Zugangsdaten.
- Reproduzierbare Builds.
- OCI-kompatible Image-Metadaten.

Die Anwendung muss sowohl mit interner als auch mit externer Infrastruktur funktionieren.

## 30.7 Docker Compose

Liefere eine vollständige, kommentierte Docker-Compose-Konfiguration einschließlich `.env.example`.

Unterstütze:

- Mise.
- Optionales internes PostgreSQL.
- Optionales internes Valkey.
- Externes PostgreSQL.
- Externes Valkey.
- Local Storage.
- Externes S3.
- Optionales OIDC.
- Persistente Volumes.
- Healthchecks.
- Kontrollierte Datenbankmigrationen.

Verwende Compose-Profile oder getrennte Override-Dateien, sofern dies die unterschiedlichen Betriebsarten verständlicher macht.

Es muss möglich sein, ausschließlich Mise zu starten und sämtliche Infrastrukturkomponenten extern bereitzustellen.

Dokumentiere alle unterstützten Konfigurationen.

## 30.8 Kubernetes und Helm

Ein vollständig funktionsfähiges Helm-Chart ist verbindlicher Bestandteil des Projekts und jedes Releases.

Das Helm-Chart darf kein nachträgliches Beispiel oder unvollständiges Deployment-Template sein.

Verwende beispielsweise folgende Projektstruktur:

```text
charts/
  mise/
    Chart.yaml
    Chart.lock
    values.yaml
    values.schema.json
    questions.yml
    README.md
    templates/
    examples/
```

Das Chart muss sämtliche offiziell unterstützten Deployment-Konfigurationen abbilden.

### Kubernetes-Ressourcen

Unterstütze:

- Deployment.
- Service.
- Ingress.
- TLS.
- ConfigMaps.
- Secrets.
- PersistentVolumeClaims.
- ServiceAccount.
- Optionales HorizontalPodAutoscaler.
- Optionales PodDisruptionBudget.
- Optionale NetworkPolicies.
- Liveness Probe.
- Readiness Probe.
- Startup Probe, sofern sinnvoll.
- Kontrollierte Datenbankmigrationen.

### Konfigurierbarkeit

Unterstütze:

- Replica Count.
- Image Repository.
- Image Tag.
- Image Pull Policy.
- Image Pull Secrets.
- Ressourcenanforderungen und Limits.
- Pod Security Context.
- Container Security Context.
- Node Selector.
- Tolerations.
- Affinity.
- Topology Spread Constraints.
- Zusätzliche Environment Variables.
- Zusätzliche Volume Mounts, sofern sinnvoll.
- Bestehende Kubernetes-Secrets.
- Bestehende PersistentVolumeClaims.
- Konfigurierbare StorageClasses.

### Abhängigkeiten

PostgreSQL und Valkey sollen als unabhängig aktivierbare Helm-Abhängigkeiten oder vollständig verwaltete Chart-Komponenten bereitgestellt werden.

Verwende gepflegte, vertrauenswürdige und langfristig verfügbare Abhängigkeiten.

Pinne die verwendeten Chart-Versionen und liefere ein konsistentes `Chart.lock`, sofern Helm-Abhängigkeiten verwendet werden.

Keine verpflichtenden zusätzlichen Infrastrukturkomponenten.

### Beispielhafte Values-Struktur

Die folgende Struktur dient als Orientierung und kann bei begründeter Notwendigkeit angepasst werden:

```yaml
replicaCount: 1

image:
  repository: ghcr.io/OWNER/mise
  tag: ""
  pullPolicy: IfNotPresent

ingress:
  enabled: false
  className: ""
  annotations: {}
  hosts: []
  tls: []

postgresql:
  enabled: true
  auth:
    database: mise
    username: mise
    existingSecret: ""
  primary:
    persistence:
      enabled: true
      storageClass: ""
      size: 10Gi

externalPostgresql:
  host: ""
  port: 5432
  database: mise
  username: mise
  existingSecret: ""
  sslMode: prefer

valkey:
  enabled: true
  auth:
    enabled: true
    existingSecret: ""
  persistence:
    enabled: false

externalValkey:
  enabled: false
  host: ""
  port: 6379
  username: ""
  existingSecret: ""
  tls: false

storage:
  type: local

  local:
    mountPath: /data/media
    persistence:
      enabled: true
      existingClaim: ""
      storageClass: ""
      accessMode: ReadWriteOnce
      size: 20Gi

  s3:
    endpoint: ""
    region: ""
    bucket: ""
    prefix: ""
    existingSecret: ""
    forcePathStyle: false

auth:
  local:
    enabled: true
    registrationEnabled: false

  oidc:
    enabled: false
    providerName: "Single Sign-On"
    issuerUrl: ""
    clientId: ""
    existingSecret: ""
    scopes:
      - openid
      - profile
      - email
    autoProvisionUsers: false

resources: {}

nodeSelector: {}

tolerations: []

affinity: {}
```

Passe die tatsächliche Values-Struktur an die verwendeten Helm-Abhängigkeiten an. Die gezeigte Struktur ist lediglich illustrativ. Bevorzuge für Rancher eindeutige Modusfelder wie `postgresql.mode` (`builtin` / `external`), `valkey.mode` (`builtin` / `external` / `disabled`, sofern unterstützt) und `storage.type` (`local` / `s3`). Falls Helm-Subcharts eigene `enabled`-Werte benötigen, stelle konsistente Abhängigkeitsbedingungen sicher; widersprüchliche Einstellungen sind abzulehnen.

Implementiere eine eindeutige Auswahl und Validierung der Betriebsarten.

Ungültige Kombinationen müssen bereits bei Helm-Validierung oder Anwendungsstart mit verständlichen Fehlermeldungen abgelehnt werden.

## 30.9 Rancher-Integration mit questions.yml

Das Helm-Chart muss eine vollständige und gepflegte `questions.yml` enthalten.

Diese Datei dient zur komfortablen grafischen Konfiguration innerhalb von Rancher Apps & Marketplace.

Die wichtigsten Deployment-Optionen müssen direkt über die Rancher-Oberfläche konfigurierbar sein, ohne dass Benutzer zwingend YAML manuell bearbeiten müssen.

Verwende sinnvolle Gruppen, sprechende Feldnamen, verständliche Beschreibungen, passende Eingabetypen und bedingte Sichtbarkeit.

### Konfigurationsgruppen

**General**

- Anwendungs-URL.
- Replica Count.
- Image-Konfiguration.
- Zeitzone.
- Allgemeine Anwendungseinstellungen.

**Ingress & Networking**

- Ingress aktivieren.
- Ingress Class.
- Hostname.
- TLS.
- TLS Secret.
- Weitere erforderliche Netzwerkeinstellungen.

**PostgreSQL**

- Auswahl zwischen Built-in und External.
- Interne Datenbankkonfiguration.
- Externe Datenbankadresse.
- Port.
- Datenbankname.
- Benutzername.
- Passwort beziehungsweise Existing Secret.
- TLS.
- Persistenz.
- StorageClass.
- Speichergröße.

**Valkey**

- Auswahl zwischen Built-in, External und Disabled, sofern unterstützt.
- Interne Valkey-Konfiguration.
- Externe Verbindungsdaten.
- Authentifizierung.
- Existing Secret.
- TLS.
- Optionale Persistenz.

**Storage**

- Auswahl zwischen Local Storage und S3.
- Local-Storage-Konfiguration.
- PersistentVolumeClaim.
- StorageClass.
- Speichergröße.
- Access Mode.
- S3 Endpoint.
- Region.
- Bucket.
- Prefix.
- Zugangsdaten beziehungsweise Existing Secret.
- Path-Style-Konfiguration.

**Authentication & SSO**

- Lokale Authentifizierung.
- Registrierung.
- OIDC aktivieren.
- Provider-Name.
- Issuer URL.
- Client ID.
- Client Secret beziehungsweise Existing Secret.
- Automatische Benutzerbereitstellung.

**Resources & Scheduling**

- CPU Requests.
- CPU Limits.
- Memory Requests.
- Memory Limits.
- Weitere sinnvoll über die Oberfläche konfigurierbare Scheduling-Optionen.

### Bedingte Sichtbarkeit

Nutze die von Rancher tatsächlich unterstützten Mechanismen wie `show_if` und `subquestions`, sofern für die Zielversion geeignet.

Beispiele:

- Externe PostgreSQL-Felder nur bei externer PostgreSQL-Konfiguration anzeigen.
- Interne PostgreSQL-Persistenz nur bei interner Datenbank anzeigen.
- Externe Valkey-Felder nur bei externer Valkey-Konfiguration anzeigen.
- Local-Storage-Felder nur bei Local Storage anzeigen.
- S3-Felder nur bei S3 anzeigen.
- OIDC-Felder nur bei aktiviertem SSO anzeigen.
- TLS-Felder nur bei aktivierter entsprechender TLS-Konfiguration anzeigen.

Die grafische Rancher-Konfiguration und eine manuelle Installation über Helm müssen dieselben gültigen Values erzeugen können.

Die `questions.yml` muss vollständig mit der tatsächlichen `values.yaml`, dem `values.schema.json` und den Helm-Templates übereinstimmen.

Verweise niemals auf Values, die im Chart nicht existieren.

Passwörter und andere sensible Eingaben müssen als solche behandelt werden. Dokumentiere, dass Passwortfelder in Rancher allein keine sichere Secret-Verwaltung garantieren. Bevorzuge für produktive Installationen vorhandene Kubernetes-Secrets.

Prüfe die Rancher-Kompatibilität anhand der offiziellen Dokumentation. Behaupte keine erfolgreich getestete Rancher-Integration, wenn keine entsprechende Testumgebung verfügbar ist.

## 30.10 Deployment-Beispiele

Liefere vollständige Values-Beispiele unter `charts/mise/examples/`.

Mindestens:

- `standalone.yaml` – internes PostgreSQL, internes Valkey und Local Storage.
- `external-postgresql.yaml` – externes PostgreSQL.
- `external-valkey.yaml` – externes Valkey.
- `local-storage.yaml` – persistentes lokales Dateisystem.
- `s3-storage.yaml` – externer S3-kompatibler Speicher.
- `oidc.yaml` – optionales SSO.
- `ingress-tls.yaml` – Ingress mit HTTPS.
- `high-availability.yaml` – mehrere Mise-Replikate mit kompatibler gemeinsam genutzter Infrastruktur.
- `external-infrastructure.yaml` – vollständig externe Infrastruktur mit PostgreSQL, Valkey und S3.

Alle Beispiele müssen mit dem tatsächlichen Chart kompatibel und frei von echten Zugangsdaten sein.

## 30.11 Backup, Restore und Updates

Dokumentiere:

- Backup und Restore der PostgreSQL-Datenbank.
- Backup und Restore lokal gespeicherter Medien.
- Backup-Strategien für S3.
- Wiederherstellung der Anwendung.
- Migration zwischen Storage-Backends.
- Wechsel zwischen interner und externer Infrastruktur.
- Server-Updates.
- Helm-Upgrades.
- Datenbankmigrationen.
- Einschränkungen bei Rollbacks.
- Wiederherstellung nach fehlgeschlagenen Deployments.

Ein Frontend-PWA-Update darf niemals als automatisches Server-Update dargestellt werden.

---

# 31. Sicherheit

Berücksichtige:

- Benutzer- und Haushaltsisolation
- serverseitige Berechtigungsprüfung
- sichere Sessions
- Passwortsicherheit
- CSRF-Schutz
- XSS-Schutz
- SSRF-Schutz
- sichere Datei-Uploads
- sichere Markdown-Verarbeitung
- sichere externe Importe
- Eingabevalidierung
- MCP-Sicherheit
- Token-Widerruf
- Rate Limiting
- Audit Logging
- Schutz vor IDOR
- Logging ohne Leaken sensibler Daten

---

# 32. Performance und Qualität

Berücksichtige:

- kleine Bundles
- Lazy Loading
- effiziente Datenbankabfragen
- Datenbankindizes
- Paginierung
- gute Ladezustände
- sinnvolle Fehlerzustände
- optimistische UI nur mit sauberer Fehlerbehandlung
- strukturierte Logs
- gute Mobile-Performance

---

# 33. Barrierefreiheit

Ziel: WCAG 2.2 AA.

Berücksichtige:

- Farbkontraste
- sichtbaren Fokus
- semantisches HTML
- zugängliche Dialoge
- korrekte ARIA
- Screenreader
- sinnvolle Tab-Reihenfolge
- ausreichende Touch-Ziele
- reduzierte Animationen
- verständliche Fehlermeldungen

---

# 34. Tests

Implementiere sinnvolle automatisierte Tests.

## Unit
- Portionsskalierung
- Mengen und Brüche
- Bereiche
- Einheiten
- nicht skalierbare Mengen
- Zutatenreferenzen
- Einkaufslistenzusammenführung
- Timer
- Validierung
- Berechtigungen

## Integration
- Login
- Sessions
- Kochbücher
- Rezept-CRUD
- Freigaben
- Medien
- API
- MCP
- Konflikte
- Migrationen

## E2E
- Benutzer anlegen
- Kochbuch erstellen
- Rezept erstellen
- Rezept importieren
- Kochbuch teilen
- Portion ändern
- Kochmodus
- Timer
- Einkaufsliste
- Theme-Wechsel
- Offline-Nutzung
- PWA-Update

---

# 35. CI/CD, Versionierung und Releases

## 35.1 Entwicklungsbefehle

Stelle einheitliche pnpm-Befehle bereit:

- `pnpm dev`
- `pnpm build`
- `pnpm preview`
- `pnpm lint`
- `pnpm format`
- `pnpm format:check`
- `pnpm typecheck`
- `pnpm test`
- `pnpm test:unit`
- `pnpm test:integration`
- `pnpm test:e2e`
- `pnpm db:migrate`
- `pnpm db:generate`
- `pnpm release:version`

Alle dokumentierten Befehle müssen tatsächlich funktionieren.

## 35.2 Versionierung

Implementiere:

- `pnpm release:version patch`
- `pnpm release:version minor`
- `pnpm release:version major`
- `pnpm release:version X.Y.Z`
- `pnpm release:version --dry-run`

Unterstütze SemVer einschließlich Vorabversionen.

Aktualisiere zusammenhängend:

- Eigene `package.json`-Versionen.
- Relevante Build-Metadaten.
- Helm Chart Version.
- Helm Chart `appVersion`.
- Weitere tatsächlich versionsgebundene Projektmetadaten.

Mise und das mitgelieferte Helm-Chart sollen standardmäßig gemeinsam versioniert und veröffentlicht werden.

Fremde Abhängigkeiten und deren Lockfile-Versionen dürfen nicht unbeabsichtigt geändert werden.

Prüfe vor Änderungen:

- Gültigkeit der neuen Version.
- Konsistenz des Ausgangsstands.
- Unzulässige Downgrades.
- Zusammengehörigkeit aller versionsgebundenen Dateien.

Bei Schreibfehlern darf kein teilweise aktualisierter Versionsstand zurückbleiben. Der Dry Run nimmt keine Dateiänderungen vor und kann mit einer Zielversion beziehungsweise einem Versionsschritt kombiniert werden.

Der Versionsbefehl darf weder automatisch committen noch Tags erstellen oder pushen.

## 35.3 GitHub Actions

Lege die Release-Pipeline unter `.github/workflows` an.

Produktions-Builds und Veröffentlichungen starten ausschließlich bei Push eines gültigen Versionstags:

- `X.Y.Z`
- `vX.Y.Z`
- SemVer-Vorabversionen wie `vX.Y.Z-rc.1`

Separate nicht veröffentlichende PR-Prüfungen sind zulässig.

Verwende aktuelle geeignete GitHub Actions mit Node-24-Laufzeit. Die Node-Version der Anwendung wird unabhängig davon konfiguriert.

## 35.4 Release-Preflight

Prüfe vor aufwendigen Builds:

- Tag- und Manifestversionen.
- Helm Chart Version.
- Helm `appVersion`.
- Projektidentität.
- Konfiguration.
- Benötigte Berechtigungen.
- Abhängigkeiten.
- Konsistenz der Release-Metadaten.

Veröffentliche keine inkonsistenten Releases.

## 35.5 Qualitätsprüfungen

Führe vor Veröffentlichung mindestens folgende Prüfungen durch:

- Eingefrorene Lockfile-Installation.
- Formatierung.
- Linting.
- TypeScript.
- Unit-Tests.
- Integrationstests.
- Relevante End-to-End-Tests.
- Anwendungs-Build.
- PWA-Build.
- REST-API-Validierung.
- MCP-Schema-Validierung.
- Datenbankmigrationen.
- Docker-Build.
- Helm Lint.
- Helm Dependency Build.
- Helm Template.
- Validierung des Values-Schemas.
- Konsistenzprüfung der `questions.yml`.
- Rendering sämtlicher offizieller Values-Beispiele.

Teste insbesondere die unterschiedlichen Kombinationen aus internem und externem PostgreSQL, Valkey, Local Storage, S3 und optionalem OIDC.

## 35.6 Container-Veröffentlichung

Veröffentliche das Mise-Container-Image unter:

`ghcr.io/<owner-kleingeschrieben>/<repo-kleingeschrieben>`

Unterstütze:

- linux/amd64.
- linux/arm64.
- Versions-Tags.
- OCI-Metadaten.
- SBOM.
- Build-Provenance.
- Image-Digests.

Verwende den Workflow-`GITHUB_TOKEN` für GHCR.

Der Tag `latest` wird ausschließlich bei stabilen Releases aktualisiert.

Vorabversionen dürfen stabile Tags nicht überschreiben.

## 35.7 Helm-Chart-Veröffentlichung

Das Helm-Chart ist verpflichtender Bestandteil jedes Mise-Releases.

Die Release-Pipeline muss:

1. Helm-Abhängigkeiten anhand des Lockfiles auflösen.
2. Das vollständige Chart validieren.
3. Sämtliche Beispielkonfigurationen prüfen.
4. Die Konsistenz der Rancher-`questions.yml` prüfen.
5. Das Chart einschließlich benötigter Abhängigkeiten paketieren.
6. Eine SHA-256-Prüfsumme erzeugen.
7. Das Chart als GitHub-Release-Asset veröffentlichen.
8. Das Chart zusätzlich in einer OCI-kompatiblen Helm Registry unter GHCR veröffentlichen.

Beispiel für die OCI-Struktur:

`oci://ghcr.io/<owner-kleingeschrieben>/charts/mise`

Beispiel für das Release-Asset:

`mise-X.Y.Z.tgz`

Das veröffentlichte Helm-Chart muss enthalten:

- `Chart.yaml`
- `Chart.lock`, sofern Abhängigkeiten verwendet werden.
- `values.yaml`
- `values.schema.json`
- `questions.yml`
- Kubernetes-Templates.
- Benötigte paketierte Chart-Abhängigkeiten.
- Dokumentation.
- Values-Beispiele.

Das Chart muss standardmäßig exakt die zum jeweiligen Release gehörende Mise-Image-Version verwenden.

Verwende kein `latest` als produktiven Standard-Image-Tag innerhalb veröffentlichter Helm-Charts.

Dokumentiere die Installation über:

- Helm OCI Registry.
- Heruntergeladenes Helm-Chart.
- Rancher-kompatible Chart-Bereitstellung.

Falls Rancher für die verwendete Version oder Bereitstellungsart ein klassisches Helm-Repository benötigt, stelle zusätzlich einen kompatiblen HTTPS-Helm-Repository-Endpunkt mit `index.yaml` bereit.

Dieser kann beispielsweise über GitHub Pages veröffentlicht werden.

Ein GitHub-Release-Asset allein ist kein vollständiges Helm-Repository.

Stabile Releases und Vorabversionen müssen getrennt behandelt werden. Ältere Release-Jobs dürfen keine neueren Repository-Stände überschreiben.

## 35.8 GitHub Releases

Erstelle für den exakten Versionstag einen Release-Entwurf.

Veröffentliche mindestens:

- Paketiertes Helm-Chart.
- Helm-Chart-SHA-256-Prüfsumme.
- Docker-Compose-Konfiguration.
- `.env.example`.
- Release-Notizen.
- Installationsinformationen.
- Verweise auf die veröffentlichten Container-Images.
- Container-Digests.
- SBOM und weitere erzeugte Sicherheitsartefakte.

Veröffentliche den Release erst, wenn alle erforderlichen Builds und Prüfungen erfolgreich abgeschlossen wurden und sämtliche benötigten Artefakte vorliegen.

Bei bestehenden Releases dürfen fehlende Artefakte ergänzt werden.

Unterschiedliche Bytes unter bereits veröffentlichten Asset-Namen dürfen nicht stillschweigend überschrieben werden.

Serialisiere Veröffentlichungen und verhindere, dass verspätete ältere Release-Jobs neuere stabile Releases überschreiben.

## 35.9 Dokumentation

Dokumentiere vollständig:

- Lokale Entwicklung.
- Versionsänderung.
- Release-Erstellung.
- GitHub Actions.
- GHCR.
- Helm OCI Registry.
- Rancher Apps & Marketplace.
- Chart-Repository-Einrichtung.
- Benötigte GitHub-Berechtigungen.
- Gegebenenfalls GitHub Pages.
- Installation und Upgrade.
- Wiederholung fehlgeschlagener Release-Jobs.

Commit-Push, Tag-Push und produktive Veröffentlichung dürfen ausschließlich im ausdrücklich beauftragten Umfang erfolgen.

---

# 36. Dokumentation

Erstelle und pflege mindestens:

- `AGENTS.md`
- `README.md`
- `docs/PRODUCT.md`
- `docs/ARCHITECTURE.md`
- `docs/DESIGN.md`
- `docs/MCP.md`
- `docs/DEPLOYMENT.md`
- `docs/RELEASE.md`
- `docs/ROADMAP.md`

Dokumentiere nur tatsächlich implementierte Funktionen.

---

# 37. Implementierungsreihenfolge

## Phase 1 – Fundament
- Repository analysieren
- Architektur
- Datenmodell
- Themes
- Design Tokens
- Grundkomponenten
- i18n
- PWA-Basis

## Phase 2 – Benutzer und Inhalte
- Auth
- Benutzer
- Kochbücher
- Freigaben
- Rezeptmodell
- Berechtigungen

## Phase 3 – Kernerlebnis
- Startseite
- Kochbuchbibliothek
- Rezeptbibliothek
- Rezeptdetailansicht
- Editor
- Portionslogik
- Mengen
- Alerts
- Geräteinfos

## Phase 4 – Integrationen
- REST-API
- MCP-Server
- MCP-Auth
- MCP-Import
- Dokumentation für ChatGPT-Workflow

## Phase 5 – Alltagstauglichkeit
- Kochmodus
- Timer
- Einkaufsliste
- Suche
- Offline-Funktionen

## Phase 6 – Produktion
- Docker
- Compose
- Helm
- CI/CD
- Versionierung
- Tests
- Sicherheitsprüfungen
- Dokumentation

---

# 38. Priorisierter vertikaler Workflow

Priorisiere früh einen funktionierenden End-to-End-Ablauf:

1. Benutzer anmelden
2. Kochbuch erstellen
3. Rezept per MCP importieren und alternativ manuell erstellen
4. Rezept hochwertig anzeigen
5. Portionen anpassen
6. Rezept im Kochmodus verwenden
7. Kochbuch mit zweitem Benutzer teilen
8. Einkaufsliste erzeugen
9. App als iPhone-PWA nutzen

Erst danach weitere Features ausbauen.

---

# 39. Abnahmekriterien

Die Anwendung gilt erst als fertig, wenn mindestens Folgendes tatsächlich funktioniert:

- iPhone-PWA installierbar
- hochwertige mobile Navigation
- persönliche und gemeinsame Kochbücher
- Kochbücher sehen visuell wie echte, hochwertige Bücher aus
- Rezepte können mehreren Kochbüchern zugeordnet werden
- Rezepte werden hochwertig dargestellt
- Mengen skalieren korrekt
- Zubereitungsschritte referenzieren Zutaten korrekt
- Markdown-Alerts funktionieren
- Geräte-/Thermomix-Angaben funktionieren optional
- Kochmodus funktioniert
- Timer sind wiederherstellbar
- Offline gespeicherte Rezepte sind benutzbar
- Einkaufsliste funktioniert
- gemeinsames Kochbuch funktioniert
- MCP-Import funktioniert
- Rechte werden sauber geprüft
- Docker Compose funktioniert
- Helm/Kubernetes funktioniert mit interner und externer PostgreSQL-Instanz sowie internem und externem Valkey
- Local Storage und S3 funktionieren als gleichwertige Speicheroptionen
- Lokale Anmeldung funktioniert ohne OIDC; optionales OIDC-SSO funktioniert in einer geeigneten Testumgebung
- Das Helm-Chart enthält eine mit Values und Templates konsistente `questions.yml` für Rancher Apps & Marketplace
- Jeder Release enthält das zur App-Version passende Helm-Chart als `.tgz` mit SHA-256-Prüfsumme und veröffentlicht es zusätzlich in GHCR als OCI-Chart
- Doku ist vorhanden und ehrlich

---

# 40. Verbindliche Arbeitsweise

Behandle diesen Prompt als vollständige Produktspezifikation.

Falls Anforderungen miteinander kollidieren, gelten die spezifischen Anforderungen von **Mise** vor allgemeinen Vorlagen.

Alte Desktop-, Tauri-, Rust-, Flatpak- oder Multi-Theme-Vorgaben gelten ausdrücklich **nicht**.

Arbeite nicht nur an einem Gerüst oder an einer schönen Demo, sondern an einer tatsächlich nutzbaren, langlebigen Anwendung.

Nutze vorhandene technische Dokumentation und ggf. vorhandene MCP-Server für Nuxt / Nuxt UI / relevante Framework-Dokumentation, wenn verfügbar.

Führe visuelle Prüfungen im Browser regelmäßig durch, insbesondere in iPhone-Viewports.

Dokumentiere ehrlich:
- was fertig ist
- was teilweise fertig ist
- was noch offen ist
- welche Einschränkungen bestehen

Implementiere keine funktionslosen Buttons oder simulierten Features als „fertig“.

Das Ergebnis soll eine echte, hochwertige Produktbasis für **Mise** sein.
