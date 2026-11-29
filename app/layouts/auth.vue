<template>
  <div
    class="flex min-h-dvh flex-col items-center justify-center bg-default px-4 pt-[max(2rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]"
  >
    <main id="main" class="w-full max-w-sm">
      <div class="mb-8 flex flex-col items-center gap-3 text-center">
        <BrandMiseMark :size="56" decorative />
        <BrandMiseWordmark size="lg" />
      </div>
      <slot />
    </main>
  </div>
</template>
