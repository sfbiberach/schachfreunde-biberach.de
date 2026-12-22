<script setup lang="ts">
defineProps<{
  label: string
  placeholder: string
  hasFilters: boolean
}>()
const emit = defineEmits<{ reset: [event: MouseEvent] }>()
const search = defineModel<string>({ required: true })
const input = useTemplateRef('input')
const inputRef = computed(() => input.value?.inputRef)
const filterStyle = useAppConfig().app.blogFilters

defineExpose({ inputRef })
</script>

<template>
  <UInput
    ref="input"
    :model-value="search"
    :size="filterStyle.size"
    :ui="{ ...filterStyle.field, base: [filterStyle.field.base, '[&::-webkit-search-cancel-button]:appearance-none'], trailing: 'pe-1' }"
    type="search"
    icon="i-lucide-search"
    :aria-label="label"
    :placeholder="placeholder"
    aria-keyshortcuts="/"
    @update:model-value="search = String($event)"
  >
    <template #trailing>
      <UTooltip v-if="hasFilters" text="Filter zurücksetzen">
        <UButton
          size="xs"
          color="neutral"
          variant="ghost"
          square
          aria-label="Filter zurücksetzen"
          icon="i-lucide-x"
          @click="emit('reset', $event)"
        />
      </UTooltip>
      <UKbd v-else aria-hidden="true" value="/" class="me-1" />
    </template>
  </UInput>
</template>
