<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'

withDefaults(defineProps<ButtonProps>(), {
  color: 'neutral',
  variant: 'soft',
  size: 'sm',
})
</script>

<template>
  <UButton
    v-bind="$props"
    class="min-w-0 max-w-full max-sm:px-2"
    :ui="{
      ...ui,
      label: 'min-w-0 overflow-visible text-start text-clip wrap-anywhere whitespace-normal',
    }"
  />
</template>
