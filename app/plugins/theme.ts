export default defineNuxtPlugin({
  enforce: 'post',
  setup() {
    const appConfig = useAppConfig()

    if (import.meta.client) {
      function updateNeutralColor() {
        const color = localStorage.getItem('nuxt-ui-neutral')
        if (color) {
          appConfig.ui.colors.neutral = color
        }
      }

      function updateRadius() {
        const radius = localStorage.getItem('nuxt-ui-radius')
        if (radius) {
          appConfig.theme.radius = Number.parseFloat(radius)
        }
      }

      function updateBlackAsPrimary() {
        const blackAsPrimary = localStorage.getItem('nuxt-ui-black-as-primary')
        if (blackAsPrimary) {
          appConfig.theme.blackAsPrimary = blackAsPrimary === 'true'
        }
      }

      updateNeutralColor()
      updateRadius()
      updateBlackAsPrimary()
    }

    if (import.meta.server) {
      useHead({
        script: [{
          innerHTML: `
            const colorStyle = document.querySelector('style#nuxt-ui-colors');
            const neutralColor = localStorage.getItem('nuxt-ui-neutral');
            if (colorStyle && neutralColor) {
              colorStyle.innerHTML = colorStyle.innerHTML.replace(
                /(--ui-color-neutral-\\d{2,3}:\\s*var\\(--color-)${appConfig.ui.colors.neutral}(-\\d{2,3}.*?\\))/g,
                \`$1\${neutralColor === 'neutral' ? 'old-neutral' : neutralColor}$2\`
              );
            }
            `.replace(/\s+/g, ' '),
          type: 'text/javascript',
          tagPosition: 'bodyOpen',
        }, {
          innerHTML: `
            const radiusStyle = document.querySelector('style#nuxt-ui-radius');
            if (radiusStyle && localStorage.getItem('nuxt-ui-radius')) {
              radiusStyle.textContent = ':root { --ui-radius: ' + localStorage.getItem('nuxt-ui-radius') + 'rem; }';
            }
          `.replace(/\s+/g, ' '),
          type: 'text/javascript',
          tagPriority: -1,
        }, {
          innerHTML: `
            const primaryStyle = document.querySelector('style#nuxt-ui-black-as-primary');
            if (primaryStyle) {
              primaryStyle.textContent = localStorage.getItem('nuxt-ui-black-as-primary') === 'true'
                ? ':root { --ui-primary: black; } .dark { --ui-primary: white; }'
                : '';
            }
          `.replace(/\s+/g, ' '),
        }],
      })
    }
  },
})
