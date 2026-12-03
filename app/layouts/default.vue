<script setup lang="ts">
const { t } = useI18n()
const { items, isActive } = useMainNavigation()
</script>

<template>
  <div class="min-h-dvh bg-default lg:flex">
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:fixed focus:top-[max(0.5rem,env(safe-area-inset-top))] focus:left-2 focus:z-50 focus:rounded-md focus:bg-elevated focus:px-3 focus:py-2"
    >
      {{ t('common.skipToContent') }}
    </a>

    <!-- Desktop / tablet landscape: sidebar -->
    <aside
      class="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-default bg-default px-4 py-6 lg:flex"
    >
      <NuxtLink to="/" class="mb-8 flex items-center gap-2.5 px-2" :aria-label="t('nav.brandHome')">
        <BrandMiseMark :size="32" decorative />
        <BrandMiseWordmark size="md" />
      </NuxtLink>
      <nav :aria-label="t('nav.main')">
        <ul class="space-y-1">
          <li v-for="item in items" :key="item.key">
            <NuxtLink
              :to="item.to"
              class="flex items-center gap-3 rounded-md px-3 py-2.5 text-[0.95rem] font-medium transition-colors"
              :class="
                isActive(item)
                  ? 'bg-primary-subtle text-highlighted'
                  : 'text-toned hover:bg-hover hover:text-highlighted'
              "
              :aria-current="isActive(item) ? 'page' : undefined"
            >
              <UIcon
                :name="item.icon"
                class="size-5"
                :class="isActive(item) ? 'text-primary' : ''"
              />
              {{ t(`nav.${item.key}`) }}
            </NuxtLink>
          </li>
        </ul>
      </nav>
    </aside>

    <!-- Content -->
    <div class="min-w-0 flex-1">
      <main
        id="main"
        class="mx-auto w-full max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-6 lg:px-10 lg:pt-10 lg:pb-12"
      >
        <slot />
      </main>
    </div>

    <!-- Running kitchen timers stay visible (and audible) outside cooking mode. -->
    <ClientOnly><CookingTimerIndicator /></ClientOnly>

    <!-- Mobile: bottom tab bar -->
    <nav
      :aria-label="t('nav.main')"
      class="fixed inset-x-0 bottom-0 z-40 border-t border-default bg-default/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul class="mx-auto flex max-w-lg items-stretch justify-around px-1">
        <li v-for="item in items" :key="item.key" class="flex-1">
          <NuxtLink
            :to="item.to"
            class="flex min-h-14 flex-col items-center justify-center gap-0.5 pt-1.5 pb-1 text-[0.75rem] font-medium"
            :class="isActive(item) ? 'text-primary' : 'text-muted'"
            :aria-current="isActive(item) ? 'page' : undefined"
          >
            <UIcon :name="item.icon" class="size-6" />
            <span class="leading-tight">{{ t(`nav.${item.key}`) }}</span>
          </NuxtLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
