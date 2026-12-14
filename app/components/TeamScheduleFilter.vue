<script setup lang="ts">
import type config from '~/app.config'

const props = defineProps<{ teams: { title: string, path: string }[] }>()
const selected = defineModel<string[]>({ required: true })
const { app } = useAppConfig()
const { category, size } = (app as typeof app & Pick<typeof config.app, 'blogFilters'>).blogFilters

const all = computed(() => selected.value.length === props.teams.length)
const chips = computed(() => [
  { path: '', title: 'Alle Mannschaften', label: 'Alle', pressed: all.value },
  ...props.teams.map(({ path, title }) => ({
    path,
    title,
    label: title.replace(/^(\d+)\. Jugendmannschaft$/u, 'Jugend $1').replace(/ Mannschaft$/u, ''),
    pressed: !all.value && selected.value.includes(path),
  })),
])

function toggle(path: string) {
  if (!path) {
    selected.value = props.teams.map(team => team.path)
  }
  else if (all.value) {
    selected.value = [path]
  }
  else {
    selected.value = selected.value.includes(path)
      ? selected.value.filter(value => value !== path)
      : [...selected.value, path]
  }
}
</script>

<template>
  <div role="group" aria-label="Mannschaften auswählen" class="flex flex-wrap gap-1">
    <UButton
      v-for="chip in chips"
      :key="chip.path"
      :color="category.color"
      :size="size"
      :ui="category.ui"
      v-bind="chip.pressed ? category.active : category.inactive"
      :aria-pressed="chip.pressed"
      :aria-label="chip.title"
      :label="chip.label"
      @click="toggle(chip.path)"
    />
  </div>
</template>
