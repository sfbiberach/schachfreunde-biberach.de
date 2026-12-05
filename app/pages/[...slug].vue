<script setup lang="ts">
definePageMeta({
  validate: isContentPageRoute,
})

const { data: page } = await usePageContent({ collection: 'content' })
useSiteOgImage(page, { kind: 'page', eyebrow: 'Rechtliches' })
</script>

<template>
  <LegalContentPage v-if="page && (page.path === '/impressum' || page.path === '/datenschutz')" :page="page" />
  <HContentPage v-else :page collection="content" />
</template>
