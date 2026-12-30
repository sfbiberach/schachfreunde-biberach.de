<script setup lang="ts">
import type { SelectProps } from '@nuxt/ui'
import type { AriaAttributes } from 'vue'
import type config from '~/app.config'

const props = defineProps<{ selected: string, teams: { title: string, path: string }[] }>()
const emit = defineEmits<{ select: [path: string] }>()
const { app } = useAppConfig()
const { field, size } = (app as typeof app & Pick<typeof config.app, 'blogFilters'>).blogFilters

const listbox: SelectProps['content'] & AriaAttributes = { 'aria-label': 'Mannschaften' }

const items = computed(() => [
  { value: 'all', label: 'Alle Mannschaften' },
  ...props.teams.map(({ path, title }) => ({ value: path, label: title })),
])
</script>

<template>
  <USelect
    :model-value="selected || 'all'"
    :items="items"
    :size="size"
    :ui="field"
    :content="listbox"
    color="neutral"
    aria-label="Mannschaft filtern"
    class="min-w-max flex-1 @max-xs:basis-full sm:w-46 sm:flex-none"
    @update:model-value="emit('select', $event === 'all' ? '' : $event)"
  />
</template>
