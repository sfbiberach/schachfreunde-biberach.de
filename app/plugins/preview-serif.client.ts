const reviewOrigin = 'https://codex-schach-ui-integration-schachfreunde-biberach-de.sf-hnbiberach.workers.dev'

// Geist Serif Regular from vercel/geist-font at ef2597cfc42f4797676df105517ccc0a1cfa6569.
const reviewSerif = `
@font-face {
  font-family: 'Geist Serif Review';
  src: url('/fonts/geist-serif-review/GeistSerif-Regular.woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
:root {
  --font-serif: 'Geist Serif Review', 'Lora', ui-serif, Georgia, serif;
}
`

export default defineNuxtPlugin(() => {
  if (window.location.origin !== reviewOrigin) {
    return
  }

  const route = useRoute()
  useHead(() => route.query.schrift === 'geist-serif'
    ? {
        style: [{ key: 'review-serif', textContent: reviewSerif }],
        meta: [{ name: 'robots', content: 'noindex, follow', tagPriority: 'high' }],
      }
    : {})
})
