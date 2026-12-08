<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'

defineProps<{ showLabel?: boolean }>()

const primaryColor = usePrimaryColor()
const colors = [
  { value: 'verein', label: 'Vereinsblau (Standard)' },
  { value: 'mannschaft', label: 'Grün' },
  { value: 'jugend', label: 'Orange' },
]

const items = computed<DropdownMenuItem[]>(() => [
  { label: 'Primärfarbe', type: 'label' },
  ...colors.map(({ value, label }): DropdownMenuItem => ({
    label,
    type: 'checkbox',
    checked: primaryColor.value === value,
    onSelect: () => {
      primaryColor.value = value
    },
  })),
])
</script>

<template>
  <UDropdownMenu :items="items" :content="{ align: 'end' }">
    <UButton
      icon="i-lucide-palette"
      color="neutral"
      variant="ghost"
      :label="showLabel ? 'Primärfarbe ändern' : undefined"
      aria-label="Primärfarbe ändern"
      :ui="{ leadingIcon: 'text-primary' }"
    />
  </UDropdownMenu>
</template>
