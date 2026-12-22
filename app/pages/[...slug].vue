<script setup lang="ts">
definePageMeta({
  validate: isContentPageRoute,
})

const { data: page, error: pageError } = await usePageContent({ collection: 'content' })
checkPageLoad(pageError.value)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Rechtliches' })
</script>

<template>
  <LegalContentPage v-if="page && (page.path === '/impressum' || page.path === '/datenschutz')" :page="page" />
  <HContentPage v-else :page collection="content" />
</template>
