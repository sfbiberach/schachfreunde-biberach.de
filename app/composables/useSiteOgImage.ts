import type { Ref } from 'vue'
import type { SiteSocialKind, SiteSocialSource } from '~~/shared/utils/siteSocialCard'
import {
  createSiteCardProps,
  createSiteSocialAlt,
  resolveSiteSocialFormat,
  siteSocialDimensions,
} from '~~/shared/utils/siteSocialCard'

interface UseSiteOgImageOptions {
  kind: SiteSocialKind
  eyebrow?: string
  url?: string
}

export function useSiteOgImage<T extends SiteSocialSource>(
  page: Ref<T | null | undefined>,
  options: UseSiteOgImageOptions,
) {
  const route = useRoute()
  const requestedFormat = import.meta.dev
    ? Array.isArray(route.query.__socialFormat)
      ? route.query.__socialFormat[0]
      : route.query.__socialFormat
    : undefined
  const format = resolveSiteSocialFormat(requestedFormat)
  const source = page.value
  const card = createSiteCardProps(source, { ...options, format })
  const dimensions = siteSocialDimensions[format]
  const alt = createSiteSocialAlt(source)

  if (import.meta.server && useAppConfig().staging) {
    // Capture a signed thumbnail before the normal card replaces the same OG slot.
    // Use the board instead of a photo to keep even article PNGs small.
    const [thumbnail] = defineOgImage('SiteCard', { ...card, format: 'thumbnail', image: undefined }, {
      ...siteSocialDimensions.square,
      alt,
      extension: 'png',
      key: format,
    })
    if (thumbnail) {
      useServerHead({ meta: [{ name: 'sfb:whatsapp', content: thumbnail, tagPriority: 1 }] })
    }
  }

  defineOgImage('SiteCard', card, {
    ...dimensions,
    alt,
    extension: 'png',
    url: format === 'og' ? options.url : undefined,
    key: format,
  })

  useSeoMeta({
    ogLocale: 'de_DE',
    ogType: options.kind === 'article' ? 'article' : 'website',
    twitterCard: 'summary_large_image',
  })

  return { alt, card, dimensions, format }
}
