import type { ContentNavigationItem } from '@nuxt/content'
import { queryCollectionNavigation } from '@nuxt/content/server'
import { defineHandler } from 'nuxt/server'

export default defineHandler(async (event) => {
  const cache = (useAppConfig().app?.search?.cache ?? {}) as Parameters<typeof createSearchCacheControl>[0]
  event.res.headers.set('Cache-Control', createSearchCacheControl(cache, import.meta.dev))
  const groups = await Promise.all(getSearchCollections().map(async (config) => {
    const query = queryCollectionNavigation(event, asPageCollection(config.name))
    const navigation: ContentNavigationItem[] = await applySearchCollectionConfig(query, config)
    if (config.name !== 'article') {
      return navigation
    }

    return navigation.map(group => group.path === '/blog' && group.children
      ? {
          ...group,
          children: group.children.flatMap(child =>
            child.path === '/blog/article' && child.page === false && child.children ? child.children : [child],
          ),
        }
      : group)
  }))
  return groups.flat()
})
