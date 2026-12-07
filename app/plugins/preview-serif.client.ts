const reviewOrigin = 'https://codex-schach-ui-integration-schachfreunde-biberach-de.sf-hnbiberach.workers.dev'

// Geist Serif Regular from vercel/geist-font at ef2597cfc42f4797676df105517ccc0a1cfa6569.
const reviewSerif = `
@font-face {
  font-family: 'Geist Serif Review';
  src: url('/fonts/geist-serif-review/GeistSerif-Regular.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}
:root {
  --font-serif: 'Geist Serif Review', 'Lora', ui-serif, Georgia, serif;
}
main :is(h1, h2, h3, h4, h5, h6) {
  font-synthesis: none;
}
main :is(h1, h2)[data-slot="title"]:not(article *, li *) {
  font-weight: 600;
  font-synthesis: weight;
  letter-spacing: -0.016em;
}
@media (width < 40rem) {
  main :is(h1, h2)[data-slot="title"]:not(article *, li *) {
    line-height: 1.14;
  }
}
main article h2[data-slot="title"],
main ol a[href^="/blog/article/"] > h3 {
  font-family: var(--font-sans);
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
