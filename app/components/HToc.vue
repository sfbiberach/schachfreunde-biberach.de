<script setup lang="ts">
import type { ContentTocLink } from '@nuxt/ui'
import { useMediaQuery, useMounted } from '@vueuse/core'
import { articleReadingProgressKey } from '~/utils/articleReadingTime'

defineProps<{
  links?: ContentTocLink[]
  title?: string
}>()

const appConfig = useAppConfig()
const reading = inject(articleReadingProgressKey, null)
const isDesktop = useMediaQuery('(min-width: 80rem)')
const mounted = useMounted()
</script>

<template>
  <UContentToc
    v-if="links?.length"
    :links="links"
    :title="title || appConfig.app.toc?.title"
    :ui="reading ? { bottom: 'hidden xl:block' } : undefined"
  >
    <template v-if="reading" #bottom>
      <BlogReadingProgress
        v-if="mounted && isDesktop"
        :target="reading.target.value"
        :reading-minutes="reading.minutes.value"
        class="border-t border-default"
      />
    </template>
  </UContentToc>
</template>
