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

    <div class="email-row col-start-2 min-w-0 text-sm leading-6">
      <ULink
        :to="`mailto:${email}`"
        :aria-label="`E-Mail an ${name}: ${email}`"
        class="email-link rounded-sm text-toned hover:underline focus-visible:underline decoration-muted underline-offset-3 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
      >
        {{ email }}
      </ULink>
      <UTooltip :text="copied ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
        <UButton
          square
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          :color="copied ? 'success' : 'neutral'"
          variant="ghost"
          size="sm"
          class="email-copy justify-center align-middle"
          :data-copied="copied"
          :aria-label="`E-Mail-Adresse von ${name} kopieren: ${email}`"
          @click="emit('copy', email)"
        />
      </UTooltip>
    </div>
  </UCard>
</template>

<style scoped>
.email-row {
  --copy-size: 2rem;
  --copy-space: calc(var(--copy-size) + 0.25rem);
  padding-inline-end: var(--copy-space);
}

.email-link {
  overflow-wrap: anywhere;
}

/* Reserve room on each line so the button always fits after the final character. */
.email-copy {
  width: var(--copy-size);
  height: var(--copy-size);
  margin-inline: 0.25rem calc(-1 * var(--copy-space));
}

@media (hover: hover) and (pointer: fine) {
  .email-row {
    --copy-size: 1.75rem;
  }

  .email-row:not(:hover) .email-copy:not(:focus-visible):not([data-copied='true']) {
    opacity: 0;
  }
}
</style>
