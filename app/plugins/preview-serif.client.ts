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
  --review-serif: 'Geist Serif Review', 'Lora', ui-serif, Georgia, serif;
  --font-serif: var(--review-serif);
  font-synthesis-weight: none;
}
.type-display,
.type-section,
.type-featured,
.type-editorial {
  font-family: var(--review-serif);
}
.type-display,
.type-section,
.type-featured {
  font-weight: 600;
  font-synthesis-weight: auto;
}
.type-display {
  letter-spacing: -0.016em;
}
@media (width < 40rem) {
  .type-display {
    line-height: 1.14;
  }
}
.type-editorial {
  font-weight: 400;
}
.type-functional {
  --font-serif: var(--font-sans);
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
