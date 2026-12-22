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
  teamDirectory?: boolean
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
  const card = {
    ...createSiteCardProps(source, { ...options, format }),
    board: format === 'square' ? 'club-v3' : options.teamDirectory && format === 'og' ? 'teams-v2' : format === 'og' ? 'wide' : 'square',
  }
  const dimensions = siteSocialDimensions[format]
  const alt = createSiteSocialAlt(source)

  if (import.meta.server && format === 'og' && !useAppConfig().isolatedReview) {
    // OG v7 prerenders only the final URL per key. Use its secondary, non-OG
    // slot for the square PNG at build time. The wide card below supplies
    // the public og:image and twitter:image. At runtime both URLs are signed.
    const [thumbnail] = defineOgImage('SiteCard', {
      ...createSiteCardProps(source, { ...options, format: 'square' }),
      board: 'club-v3',
    }, { ...siteSocialDimensions.square, alt, extension: 'png', key: import.meta.prerender ? 'twitter' : format })
    if (thumbnail) {
      useServerHead({
        meta: [{ name: 'sfb:whatsapp', content: thumbnail, tagPriority: 1 }],
      })
    }
  }

  const [wide] = defineOgImage('SiteCard', card, {
    ...dimensions,
    alt,
    extension: 'png',
    key: format,
  })

  if (import.meta.server && wide) {
    useServerSeoMeta({ twitterImage: new URL(wide, useSiteConfig().url).href, twitterImageAlt: alt })
  }

  useSeoMeta({
    ogLocale: 'de_DE',
    ogType: options.kind === 'article' ? 'article' : 'website',
    twitterCard: 'summary_large_image',
  })

  return { alt, card, dimensions, format }
}
