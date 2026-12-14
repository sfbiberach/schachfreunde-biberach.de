<script setup lang="ts">
const props = defineProps<{ teams: { title: string, path: string }[] }>()
const selected = defineModel<string[]>({ required: true })

const options = computed(() => props.teams.map(team => ({ label: team.title, value: team.path })))
const groups = computed(() => {
  const paths = options.value.map(option => option.value)
  const youth = (path: string) => path.startsWith('/mannschaften/mannschaft-jugend-')
  return [
    { label: 'Alle', paths },
    { label: 'Erwachsene', paths: paths.filter(path => !youth(path)) },
    { label: 'Jugend', paths: paths.filter(youth) },
  ]
})
const shortcuts = computed(() => groups.value.map(group => ({
  label: group.label,
  value: group.label,
  onSelect(event: Event) {
    event.preventDefault()
    selected.value = group.paths
  },
})))
const summary = computed(() => {
  const count = selected.value.length
  if (!count) {
    return 'Keine Mannschaft'
  }
  if (count === options.value.length) {
    return 'Alle Mannschaften'
  }
  if (count === 1) {
    return options.value.find(option => selected.value.includes(option.value))?.label
  }
  const group = groups.value.find(item => item.paths.length === count && item.paths.every(path => selected.value.includes(path)))
  return group?.label ?? `${count} Mannschaften`
})
</script>

<template>
  <USelect
    v-model="selected"
    multiple
    :items="[shortcuts, options]"
    aria-label="Mannschaften auswählen"
    class="w-full sm:w-56"
    :ui="{ value: 'whitespace-normal wrap-anywhere', placeholder: 'whitespace-normal wrap-anywhere', itemLabel: 'whitespace-normal wrap-anywhere' }"
  >
    {{ summary }}
  </USelect>
</template>
