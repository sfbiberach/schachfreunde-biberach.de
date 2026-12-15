<script setup lang="ts">
import type config from '~/app.config'

const props = defineProps<{ selected: string, teams: { title: string, path: string }[] }>()
const emit = defineEmits<{ select: [path: string] }>()
const { app } = useAppConfig()
const { category, size } = (app as typeof app & Pick<typeof config.app, 'blogFilters'>).blogFilters

const chips = computed(() => [
  { path: '', title: 'Alle Mannschaften', label: 'Alle' },
  ...props.teams.map(({ path, title }) => ({
    path,
    title,
    label: title.replace(/^(\d+)\. Jugendmannschaft$/u, 'J$1').replace(/^(\d+)\. Mannschaft$/u, 'M$1'),
  })),
])
</script>

<template>
  <div role="group" aria-label="Mannschaft" class="flex flex-wrap gap-1">
    <UButton
      v-for="chip in chips"
      :key="chip.path"
      :color="category.color"
      :size="size"
      :ui="category.ui"
      v-bind="selected === chip.path ? category.active : category.inactive"
      :aria-pressed="selected === chip.path"
      :aria-label="chip.title"
      :label="chip.label"
      @click="emit('select', chip.path)"
    />
  </div>
</template>
