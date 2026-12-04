<script setup lang="ts">
defineProps<{
  name: string
  role: string
  email: string
  avatar?: string
  responsibilities: string[]
  copied: boolean
}>()

const emit = defineEmits<{ copy: [email: string] }>()
</script>

<template>
  <li class="min-w-0 space-y-2 py-4">
    <UUser
      :name="name"
      :description="role"
      :ui="{ name: 'lg:text-base', description: 'lg:text-sm' }"
      :avatar="{ 'src': avatar, 'loading': 'lazy', 'aria-hidden': true }"
    />

    <p class="text-sm leading-5 text-muted lg:max-w-prose">
      {{ responsibilities.join(' · ') }}
    </p>

    <div class="flex min-w-0 items-center gap-1 lg:mt-auto">
      <ULink
        :to="`mailto:${email}`"
        :aria-label="`E-Mail an ${name}: ${email}`"
        class="inline-flex min-w-0 items-start gap-1.5 rounded-sm text-sm leading-5 text-toned lg:text-base lg:leading-6 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
      >
        <UIcon name="i-lucide-mail" class="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
        <span class="min-w-0 underline decoration-muted underline-offset-3 [overflow-wrap:anywhere]">{{ email }}</span>
      </ULink>
      <UTooltip :text="copied ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
        <UButton
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          :color="copied ? 'success' : 'neutral'"
          variant="ghost"
          size="sm"
          class="size-8 shrink-0 justify-center"
          :aria-label="`E-Mail-Adresse von ${name} kopieren: ${email}`"
          @click="emit('copy', email)"
        />
      </UTooltip>
    </div>
  </li>
</template>
