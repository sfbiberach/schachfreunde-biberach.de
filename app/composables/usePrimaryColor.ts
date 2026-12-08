export function usePrimaryColor() {
  const { ui } = useAppConfig()

  return computed({
    get: () => ui.colors.primary,
    set(color) {
      ui.colors.primary = color
      window.localStorage.setItem('nuxt-ui-primary', color)
    },
  })
}
