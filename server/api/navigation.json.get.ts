import type { ContentNavigationItem } from '@nuxt/content'
import { queryCollectionNavigation } from '@nuxt/content/server'

export default defineEventHandler(async (event) => {
  setSearchCacheHeaders(event)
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
