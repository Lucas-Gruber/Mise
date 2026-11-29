# Mise – Design

Mise soll warm, ruhig, editorial und iOS-inspiriert wirken – ein persönliches digitales Kochbuch, kein Admin-Dashboard. Spezifikation: [`MASTERPROMPT.md` §5–7](MASTERPROMPT.md).

## Themes

Unterstützt werden ausschließlich **Light (Warm Linen)**, **Dark (Deep Olive)** und **System** (Standard beim ersten Start).

- Umsetzung über `@nuxtjs/color-mode` (durch Nuxt UI eingebunden), Klasse `.dark` bzw. `.light` auf `<html>`.
- Ein Inline-Script im `<head>` setzt die Klasse vor dem ersten Rendern → kein Aufblitzen des falschen Themes.
- Präferenz wird unter dem Schlüssel `mise-color-mode` im Browser gespeichert.
- Theme-Wechsel ist rein CSS-basiert (Variablen-Tausch) und verliert daher keinen Komponenten-Zustand.

## Design-Tokens

Quelle: [`app/assets/css/main.css`](../app/assets/css/main.css). Komponenten verwenden **ausschließlich semantische Tokens**, niemals feste Farbwerte.

| Zweck               | Token / Utility                                  | Light       | Dark      |
| ------------------- | ------------------------------------------------ | ----------- | --------- |
| Hintergrund         | `--ui-bg` / `bg-default`                         | `#F8F7F2`   | `#171B18` |
| Oberfläche          | `--mise-surface` / `bg-surface`                  | `#FFFFFF`   | `#222823` |
| Oberfläche gedämpft | `--ui-bg-muted` / `bg-muted`                     | `#F0EFE8`   | `#2A312B` |
| Oberfläche erhöht   | `--ui-bg-elevated` / `bg-elevated`               | `#FFFFFF`   | `#303831` |
| Primär              | `--ui-primary` / `text-primary`, `bg-primary`    | `#4F6F52`   | `#A4BC91` |
| Primär Hover        | `--mise-primary-hover` / `bg-primary-hover`      | `#405D43`   | `#B5C9A5` |
| Auf Primär          | `--mise-on-primary` / `text-on-primary`          | `#FFFFFF`   | `#192419` |
| Primär dezent       | `--mise-primary-subtle` / `bg-primary-subtle`    | `#E6EDE2`   | `#2D3B2E` |
| Sekundär (Akzent)   | `--ui-secondary`                                 | `#B87553`   | `#D49A7B` |
| Sekundär als Text   | `--mise-secondary-text` / `text-secondary-text`  | `#96583A`   | `#D49A7B` |
| Text primär         | `--ui-text` / `text-default`, `text-highlighted` | `#242923`   | `#F1F1E9` |
| Text sekundär       | `--ui-text-toned` / `text-toned`                 | `#5D665B`   | `#C2C9BE` |
| Text gedämpft       | `--ui-text-muted` / `text-muted`                 | `#6B7066` ¹ | `#9DA69B` |
| Rahmen              | `--ui-border` / `border-default`                 | `#E2E4DA`   | `#384138` |

Weitere Tokens: Fokus (`--mise-focus`), Auswahl, Hover, deaktivierte Zustände, Status (`--ui-success|info|warning|error`), Timer (`--mise-timer-running|paused|done`), Markdown-Alerts (`--mise-alert-{note,tip,important,warning,caution}` + `-bg`), Schatten (`shadow-soft`, `shadow-raised`, `shadow-book`).

¹ Der vorgegebene Wert `#777C72` erreicht auf dem Hintergrund nur ca. 4,0 : 1. Für normalen Text wurde er minimal auf `#6B7066` abgedunkelt (WCAG AA). `#777C72` bleibt als `--ui-text-dimmed` für nicht-essenzielle Hinweise erhalten. Ebenso ist Terrakotta `#B87553` als Textfarbe zu hell; für Text dient `--mise-secondary-text`.

### Kontrastprüfung

`tests/unit/design-tokens.test.ts` liest die Tokens aus `main.css` und prüft alle relevanten Text-/Hintergrund-Paare beider Themes automatisiert auf ≥ 4,5 : 1 sowie den Fokusring auf ≥ 3 : 1.

## Typografie

Alle Schriften werden lokal über `@fontsource-variable/*` ausgeliefert – keine externen CDNs. Lizenzen (SIL OFL 1.1) liegen unter [`public/licenses/`](../public/licenses/).

- **Inter Variable** (`font-sans`, Standard): UI, Fließtext, Zutaten, Mengen
- **Lora Variable** (`font-serif`): Rezepttitel, Kochbuchcover, Editorial-Elemente – nicht für Formulare oder Navigation
- **JetBrains Mono Variable** (`font-mono`): nur technische Informationen

### Schriftgröße

Globale Basisgröße über `data-font-size` auf `<html>`: `xs` 12 px, `sm` 13 px, `md` 14 px (Standard), `lg` 16 px, `xl` 18 px. Alle Größen sind `rem`-basiert. Eingabefelder bleiben auf Touch-Geräten unabhängig davon bei ≥ 16 px, damit iOS nicht hineinzoomt.

## Bewegung

`prefers-reduced-motion` sowie die App-Einstellung (`data-reduced-motion="true"`) deaktivieren Animationen und Übergänge.
