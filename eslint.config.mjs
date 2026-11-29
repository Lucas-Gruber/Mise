// @ts-check
import withNuxt from './.nuxt/eslint.config.mjs'

export default withNuxt({
  rules: {
    // Prettier owns formatting of void elements.
    'vue/html-self-closing': [
      'warn',
      { html: { void: 'any', normal: 'always', component: 'always' } },
    ],
  },
})
