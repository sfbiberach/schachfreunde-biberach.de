// A failed Content query must not turn into a cacheable “not found”.
export function checkPageLoad(error: unknown) {
  if (error) {
    throw createError({ statusCode: 503, statusMessage: 'Content unavailable', fatal: true })
  }
}
