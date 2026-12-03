import type { MarkdownRoot } from '@nuxt/content'
import type { InjectionKey, Ref } from 'vue'

const wordsPerMinute = 230

export const articleReadingProgressKey: InjectionKey<{
  target: Ref<HTMLElement | null>
  minutes: Ref<number>
}> = Symbol('schachfreunde-article-reading-progress')

// Same reading estimate as nuxt.com, applied to Nuxt Content's MiniMark body.
export function estimateArticleReadingMinutes(body: Pick<MarkdownRoot, 'value'> | null | undefined): number {
  function countWords(nodes: MarkdownRoot['value']): number {
    return nodes.reduce((total, node) => {
      if (typeof node === 'string') {
        return total + node.split(/\s+/).filter(Boolean).length
      }
      const [, , ...children] = node
      return total + countWords(children)
    }, 0)
  }

  return Math.max(1, Math.round(countWords(body?.value ?? []) / wordsPerMinute))
}

export function getArticleReadingProgress(
  bounds: Pick<DOMRectReadOnly, 'bottom' | 'height' | 'top'>,
  viewportHeight: number,
): number {
  const scrollDistance = bounds.height - viewportHeight

  if (scrollDistance <= 0) {
    return bounds.bottom <= viewportHeight ? 1 : 0
  }

  return Math.max(0, Math.min(1, -bounds.top / scrollDistance))
}
