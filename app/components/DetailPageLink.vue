<script setup lang="ts">
import type { ButtonProps } from '@nuxt/ui'

withDefaults(defineProps<ButtonProps>(), {
  color: 'neutral',
  variant: 'soft',
  size: 'sm',
})
</script>

<template>
  <UButton v-bind="$props" class="max-sm:px-2" />
</template>
