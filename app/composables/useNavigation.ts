export interface MainNavItem {
  key: 'home' | 'cookbooks' | 'recipes' | 'shopping' | 'profile'
  to: string
  icon: string
}

/** Main navigation – identical on mobile (bottom bar) and desktop (sidebar). */
export const MAIN_NAV: readonly MainNavItem[] = [
  { key: 'home', to: '/', icon: 'i-lucide-house' },
  { key: 'cookbooks', to: '/cookbooks', icon: 'i-lucide-library-big' },
  { key: 'recipes', to: '/recipes', icon: 'i-lucide-book-open-text' },
  { key: 'shopping', to: '/shopping', icon: 'i-lucide-shopping-basket' },
  { key: 'profile', to: '/profile', icon: 'i-lucide-circle-user-round' },
]

export function useMainNavigation() {
  const route = useRoute()
  const isActive = (item: MainNavItem) =>
    item.to === '/'
      ? route.path === '/'
      : route.path === item.to || route.path.startsWith(`${item.to}/`)
  return { items: MAIN_NAV, isActive }
}
