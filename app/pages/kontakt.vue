<script setup lang="ts">
type ContactGroupId = 'board' | 'sport-youth' | 'organization'

interface ContactDetails {
  group: ContactGroupId
  order: number
  role: string
  email: string
  responsibilities: string[]
}

interface ContactPerson {
  name: string
  contact: ContactDetails
}

const groupDefinitions = [
  {
    id: 'board',
    title: 'Vorstand',
    description: 'Allgemeine Vereinsangelegenheiten und die Vertretung des Vereins.',
    icon: 'i-ph-users-three-duotone',
  },
  {
    id: 'sport-youth',
    title: 'Spielbetrieb & Jugend',
    description: 'Mannschaftsschach, Turniere, Training und Nachwuchsarbeit.',
    icon: 'i-ph-castle-turret-duotone',
  },
  {
    id: 'organization',
    title: 'Organisation & Kommunikation',
    description: 'Mitgliedschaft, Finanzen, interne Organisation und Öffentlichkeitsarbeit.',
    icon: 'i-ph-megaphone-duotone',
  },
] as const

definePageMeta({
  heroBackground: 'opacity-35',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/kontakt',
})
const { data: users } = await useAsyncData('contact-directory', () => queryCollection('user').all())
const { copy, copied } = useClipboard()
const copiedEmail = ref<string>()

usePageSeo(page)
useSiteOgImage(page, { kind: 'page', eyebrow: 'Ansprechpartner' })
const header = computed(() => resolvePageHeader(page.value))
const contactGroups = computed(() => {
  const contacts = (users.value || []) as ContactPerson[]

  return groupDefinitions.map(group => ({
    ...group,
    people: contacts
      .filter(person => person.contact?.group === group.id)
      .sort((a, b) => a.contact.order - b.contact.order),
  }))
})

function emailWasCopied(email: string) {
  return copied.value && copiedEmail.value === email
}

function copyEmail(email: string) {
  copiedEmail.value = email
  copy(email, {
    id: `contact-email-copy:${email}`,
    title: 'E-Mail-Adresse kopiert',
    description: email,
    icon: 'i-ph-check-circle-duotone',
    color: 'success',
    duration: 2500,
  })
}
</script>

<template>
  <NuxtLayout>
    <UPageHero
      v-if="header"
      :title="header.title"
      :description="header.description"
      headline="Schachfreunde Heilbronn-Biberach"
      :ui="{
        container: 'py-9! sm:py-12! lg:py-14!',
        headline: 'text-xs font-medium text-muted',
        title: 'text-4xl sm:text-5xl',
        description: 'mx-auto mt-3 max-w-xl text-base leading-relaxed',
      }"
    />

    <UContainer class="max-w-6xl pb-12 sm:pb-16">
      <nav aria-label="Kontaktbereiche" class="flex flex-wrap gap-x-5 gap-y-1 border-y border-default py-2">
        <a
          v-for="group in contactGroups"
          :key="group.id"
          :href="`#contact-group-${group.id}`"
          class="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:text-highlighted hover:underline"
        >
          {{ group.title }}
        </a>
        <a
          href="#training-und-anfahrt"
          class="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted underline-offset-4 hover:text-highlighted hover:underline lg:ml-auto"
        >
          Training & Anfahrt
          <UIcon name="i-lucide-arrow-down-right" class="size-3.5" aria-hidden="true" />
        </a>
      </nav>

      <div class="grid gap-10 pt-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-14 lg:pt-10">
        <div class="min-w-0 space-y-8">
          <section
            v-for="group in contactGroups"
            :key="group.id"
            :aria-labelledby="`contact-group-${group.id}`"
          >
            <div class="flex items-start gap-2.5">
              <UIcon :name="group.icon" class="mt-1 size-4.5 shrink-0 text-muted" aria-hidden="true" />
              <div>
                <h2 :id="`contact-group-${group.id}`" class="scroll-mt-24 text-xl font-semibold text-highlighted">
                  {{ group.title }}
                </h2>
                <p class="mt-1 text-sm leading-6 text-muted">
                  {{ group.description }}
                </p>
              </div>
            </div>

            <ul class="mt-3 divide-y divide-default border-y border-default">
              <li
                v-for="person in group.people"
                :key="person.contact.email"
                class="grid min-w-0 py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center sm:gap-4"
              >
                <div class="min-w-0 py-1">
                  <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 class="font-medium text-highlighted">
                      {{ person.name }}
                    </h3>
                    <span class="text-sm text-muted">{{ person.contact.role }}</span>
                  </div>
                  <ul class="mt-1 space-y-0.5 text-sm leading-5 text-muted">
                    <li
                      v-for="responsibility in person.contact.responsibilities"
                      :key="responsibility"
                    >
                      {{ responsibility }}
                    </li>
                  </ul>
                </div>

                <div class="flex min-w-0 items-center gap-0.5 sm:justify-end">
                  <ULink
                    :to="`mailto:${person.contact.email}`"
                    :aria-label="`E-Mail an ${person.name}: ${person.contact.email}`"
                    class="inline-flex min-h-11 min-w-0 items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
                  >
                    <UIcon name="i-lucide-mail" class="size-4 shrink-0" aria-hidden="true" />
                    <span class="wrap-anywhere">{{ person.contact.email }}</span>
                  </ULink>
                  <UTooltip :text="emailWasCopied(person.contact.email) ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
                    <UButton
                      :icon="emailWasCopied(person.contact.email) ? 'i-lucide-check' : 'i-lucide-copy'"
                      :color="emailWasCopied(person.contact.email) ? 'success' : 'neutral'"
                      variant="ghost"
                      size="sm"
                      class="size-11 shrink-0 justify-center"
                      :aria-label="`${person.contact.email} kopieren`"
                      @click="copyEmail(person.contact.email)"
                    />
                  </UTooltip>
                </div>
              </li>
            </ul>
          </section>
        </div>

        <aside
          aria-labelledby="training-und-anfahrt"
          class="border-t border-default pt-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6"
        >
          <h2 id="training-und-anfahrt" class="flex scroll-mt-24 items-center gap-2 text-xl font-semibold text-highlighted">
            <UIcon name="i-lucide-map-pin" class="size-4.5 text-muted" aria-hidden="true" />
            Training & Anfahrt
          </h2>
          <div class="mt-3 text-sm leading-6 text-muted [&_h3]:mt-3 [&_h3]:mb-1 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-highlighted">
            <HSnippet path="/snippets/training" />
          </div>
          <ULink
            to="/#training"
            class="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm text-primary underline-offset-4 hover:underline"
          >
            Zum Vereinskalender
            <UIcon name="i-lucide-arrow-right" class="size-4" aria-hidden="true" />
          </ULink>
        </aside>
      </div>
    </UContainer>
  </NuxtLayout>
</template>
