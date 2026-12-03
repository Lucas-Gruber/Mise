// Placeholders use "muted" instead of Nuxt UI's default "dimmed" text so they meet the
// WCAG 2.2 AA contrast ratio of 4.5:1 (checked by tests/e2e/accessibility.spec.ts).
const placeholder = { slots: { placeholder: 'text-muted' } }
const nativePlaceholder = { slots: { base: 'placeholder:text-muted' } }

export default defineAppConfig({
  ui: {
    colors: {
      primary: 'sage',
      secondary: 'terracotta',
      neutral: 'linen',
    },
    input: nativePlaceholder,
    textarea: nativePlaceholder,
    inputNumber: nativePlaceholder,
    inputMenu: nativePlaceholder,
    select: placeholder,
    selectMenu: placeholder,
  },
})
