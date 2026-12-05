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
  <UCard as="li" variant="soft" class="min-w-0" :ui="{ body: 'grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 p-3 sm:p-4' }">
    <UUser
      :name="name"
      :ui="{
        root: 'col-span-2 grid grid-cols-subgrid items-start gap-x-3',
        wrapper: 'min-w-0',
        name: 'whitespace-normal text-base leading-6 font-semibold',
        description: 'text-sm leading-5 text-toned',
      }"
      :avatar="{ 'src': avatar, 'text': name === 'Dr. Hubert Warsitz' ? 'HW' : undefined, 'loading': 'lazy', 'aria-hidden': true }"
    >
      <template #description>
        <span class="block">{{ role }}</span>
        <span class="mt-0.5 block max-w-prose text-muted">{{ responsibilities.join(' · ') }}</span>
      </template>
    </UUser>

    <div class="email-row col-start-2 grid w-full max-w-96 min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
      <ULink
        :to="`mailto:${email}`"
        :aria-label="`E-Mail an ${name}: ${email}`"
        class="email-link group relative inline-flex min-w-0 justify-self-start items-start gap-1.5 rounded-sm text-sm leading-5 text-toned py-1 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
      >
        <UIcon name="i-lucide-mail" class="absolute top-1.5 right-full mr-2 size-4 text-muted" aria-hidden="true" />
        <span class="min-w-0 underline decoration-muted underline-offset-3 [overflow-wrap:anywhere] lg:decoration-muted/60 lg:group-hover:decoration-current">{{ email }}</span>
      </ULink>
      <UTooltip :text="copied ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
        <UButton
          square
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          :color="copied ? 'success' : 'neutral'"
          variant="ghost"
          size="sm"
          class="email-copy size-11 justify-center"
          :data-copied="copied"
          :aria-label="`E-Mail-Adresse von ${name} kopieren: ${email}`"
          @click="emit('copy', email)"
        />
      </UTooltip>
    </div>
  </UCard>
</template>

<style scoped>
.email-link {
  padding-block: 0.75rem;
}

.email-link > [aria-hidden] {
  top: 0.875rem;
}

@media (hover: hover) and (pointer: fine) {
  .email-link {
    padding-block: 0.25rem;
  }

  .email-link > [aria-hidden] {
    top: 0.375rem;
  }

  .email-copy {
    width: 1.75rem;
    height: 1.75rem;
  }

  .email-row:not(:hover) .email-copy:not(:focus-visible):not([data-copied='true']) {
    opacity: 0;
  }
}
</style>
