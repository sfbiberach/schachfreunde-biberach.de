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
  <li class="min-w-0 space-y-2 py-4 lg:grid lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-x-3 lg:gap-y-0.5 lg:space-y-0">
    <UUser
      :name="name"
      :description="role"
      :ui="{
        root: 'lg:col-span-2 lg:grid lg:grid-cols-subgrid lg:items-start lg:gap-x-3',
        wrapper: 'lg:min-w-0',
        name: 'lg:text-lg lg:leading-6 lg:font-semibold lg:whitespace-normal',
        description: 'lg:text-sm lg:leading-5 lg:text-toned lg:whitespace-normal',
      }"
      :avatar="{ 'src': avatar, 'loading': 'lazy', 'aria-hidden': true }"
    />

    <p class="text-sm leading-5 text-muted lg:col-start-2 lg:max-w-prose lg:text-toned">
      {{ responsibilities.join(' · ') }}
    </p>

    <div class="flex min-w-0 items-start gap-1 lg:col-start-2 lg:mt-1">
      <ULink
        :to="`mailto:${email}`"
        :aria-label="`E-Mail an ${name}: ${email}`"
        class="group inline-flex min-w-0 items-start gap-1.5 rounded-sm text-sm leading-5 text-toned max-lg:mt-1.5 lg:relative lg:py-1 hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
      >
        <UIcon name="i-lucide-mail" class="mt-0.5 size-4 shrink-0 text-muted lg:absolute lg:top-1 lg:right-full lg:mr-2" aria-hidden="true" />
        <span class="min-w-0 underline decoration-muted underline-offset-3 [overflow-wrap:anywhere] lg:decoration-muted/60 lg:group-hover:decoration-current">{{ email }}</span>
      </ULink>
      <UTooltip :text="copied ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
        <UButton
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          :color="copied ? 'success' : 'neutral'"
          variant="ghost"
          size="sm"
          class="size-8 shrink-0 justify-center lg:size-7"
          :aria-label="`E-Mail-Adresse von ${name} kopieren: ${email}`"
          @click="emit('copy', email)"
        />
      </UTooltip>
    </div>
  </li>
</template>
