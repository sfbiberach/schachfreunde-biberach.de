<script setup lang="ts">
const props = defineProps<{
  selected?: string
  seasons: string[]
  loading: boolean
}>()
const emit = defineEmits<{ load: [], select: [season: string] }>()
const showLoading = useDelayedPending(() => props.loading)
</script>

<template>
  <USelectMenu
    :model-value="selected"
    :items="seasons"
    :aria-busy="loading"
    :loading="showLoading"
    :search-input="seasons.length > 8 ? { placeholder: 'Saison suchen …', autofocus: false } : false"
    icon="i-lucide-calendar-range"
    color="neutral"
    size="sm"
    class="min-w-30"
    :ui="{ base: 'ring-default', content: 'min-w-48' }"
    @pointerenter="emit('load')"
    @focusin="emit('load')"
    @update:open="open => open && emit('load')"
    @update:model-value="emit('select', $event)"
  >
    <template #default>
      <span data-slot="value" class="tabular-nums">{{ selected }}</span>
    </template>
    <template #empty>
      <span role="status">{{ loading ? '' : 'Keine passende Saison' }}</span>
    </template>
  </USelectMenu>
</template>
