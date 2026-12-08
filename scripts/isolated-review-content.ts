import { createError } from 'nuxt/server'

export default function openReviewContentDatabase(): never {
  throw createError({
    status: 503,
    statusText: 'Review content is available as prerendered pages only',
  })
}
