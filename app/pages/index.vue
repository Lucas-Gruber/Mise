<script setup lang="ts">
const colorMode = useColorMode()
const modes = ['system', 'light', 'dark'] as const
</script>

<template>
  <main class="mx-auto max-w-2xl space-y-8 p-6">
    <header class="space-y-1">
      <div class="flex items-center gap-3">
        <BrandMiseMark :size="48" /><BrandMiseWordmark size="lg" />
      </div>
      <p class="text-muted">Dein persönliches digitales Kochbuch</p>
    </header>

    <div class="flex gap-2" role="radiogroup" aria-label="Theme">
      <UButton
        v-for="mode in modes"
        :key="mode"
        :variant="colorMode.preference === mode ? 'solid' : 'outline'"
        :aria-checked="colorMode.preference === mode"
        role="radio"
        @click="colorMode.preference = mode"
      >
        {{ mode }}
      </UButton>
    </div>

    <section class="space-y-3 rounded-lg border border-default bg-surface p-5 shadow-soft">
      <h2 class="font-serif text-2xl font-semibold text-highlighted">Zitronen-Ricotta-Kuchen</h2>
      <p class="text-toned">Saftig, frisch und in 15 Minuten vorbereitet.</p>
      <ul class="space-y-1.5">
        <li><strong class="tabular-nums text-highlighted">250 g</strong> Mehl</li>
        <li><strong class="tabular-nums text-highlighted">125 g</strong> Butter</li>
        <li><strong class="tabular-nums text-highlighted">½ TL</strong> Salz</li>
      </ul>
      <p class="text-sm text-muted">
        Gedämpfter Text · Secondary <span class="text-secondary-text">Akzent</span>
      </p>
    </section>
  </main>
</template>
