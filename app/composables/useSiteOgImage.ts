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
    board: options.teamDirectory && format !== 'portrait' ? 'teams-v2' : format === 'og' ? 'wide' : 'square',
  }
  const dimensions = siteSocialDimensions[format]
  const alt = createSiteSocialAlt(source)

  if (import.meta.server) {
    // Render the directory thumbnail with pnpm media:social --path /mannschaften --format square.
    // Keep its content-hashed URL ahead of og:image for the WhatsApp rewriter.
    const thumbnail = options.teamDirectory ? '/_og/mannschaften-696523d3.png' : '/_og/verein-e58ec5fe.png'
    useServerHead({
      meta: [{ name: 'sfb:whatsapp', content: thumbnail, tagPriority: 1 }],
    })
  }

  defineOgImage('SiteCard', card, {
    ...dimensions,
    alt,
    extension: 'png',
    key: format,
  })

  useSeoMeta({
    ogLocale: 'de_DE',
    ogType: options.kind === 'article' ? 'article' : 'website',
    twitterCard: 'summary_large_image',
  })

  return { alt, card, dimensions, format }
}
