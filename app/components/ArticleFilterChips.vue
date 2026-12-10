<script setup lang="ts">
defineProps<{
  label: string
  items: { label: string, value: string }[]
  selected: string
}>()
const emit = defineEmits<{ select: [value: string] }>()
const { category, size } = useAppConfig().app.blogFilters
</script>

<template>
  <div role="group" :aria-label="label" class="flex flex-wrap gap-1">
    <UButton
      v-for="item in items"
      :key="item.value"
      :color="category.color"
      :size="size"
      :ui="category.ui"
      v-bind="selected === item.value ? category.active : category.inactive"
      :aria-pressed="selected === item.value"
      :label="item.label"
      @click="emit('select', item.value)"
    />
  </div>
</template>
