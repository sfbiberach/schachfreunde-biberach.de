import { useEventListener } from '@vueuse/core'

export function useArticleSearchShortcut(path: string, targetInput: () => HTMLInputElement | null | undefined) {
  const router = useRouter()
  useEventListener('keydown', (event: KeyboardEvent) => {
    if (router.currentRoute.value.path !== path || event.key !== '/' || event.defaultPrevented || event.isComposing || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
      return
    }
    const target = event.target
    if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"], [role="combobox"], [role="listbox"], [role="dialog"], dialog, [role="menu"]'))) {
      return
    }
    if (document.querySelector('dialog[open], [role="dialog"][data-state="open"], [role="dialog"][aria-modal="true"], [role="listbox"][data-state="open"]')) {
      return
    }
    const input = targetInput()
    if (!input?.getClientRects().length) {
      return
    }
    event.preventDefault()
    input.focus()
  })
}
