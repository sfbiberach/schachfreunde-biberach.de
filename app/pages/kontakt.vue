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
  avatar?: { src?: string }
  contact: ContactDetails
}

const groupDefinitions = [
  {
    id: 'board',
    title: 'Vorstand',
    icon: 'i-ph-users-three-duotone',
  },
  {
    id: 'sport-youth',
    title: 'Spielbetrieb & Jugend',
    icon: 'i-ph-castle-turret-duotone',
  },
  {
    id: 'organization',
    title: 'Organisation & Kommunikation',
    icon: 'i-ph-megaphone-duotone',
  },
] as const

definePageMeta({
  heroBackground: 'opacity-20',
})

const { data: page } = await usePageContent({
  collection: 'page',
  path: '/kontakt',
})
const { data: users } = await useAsyncData(
  'contact-directory',
  () => queryCollection('user').select('name', 'avatar', 'contact').all(),
)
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

const generalContact = computed(() => contactGroups.value.find(group => group.id === 'board')?.people[0]?.contact.email)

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
    <UContainer class="max-w-6xl pb-14 sm:pb-20">
      <header class="max-w-xl pt-8 pb-9 sm:pt-12 sm:pb-12">
        <h1 class="text-4xl font-semibold tracking-tight text-highlighted sm:text-5xl">
          {{ header?.title || 'Kontakt' }}
        </h1>
        <p class="mt-2 text-base leading-7 text-muted">
          Schreib uns oder komm zum Training vorbei.
        </p>

        <div class="mt-5 flex flex-wrap gap-2">
          <UButton
            v-if="generalContact"
            :to="`mailto:${generalContact}`"
            aria-label="E-Mail schreiben"
            icon="i-lucide-mail"
            size="lg"
            class="px-4 whitespace-nowrap bg-primary-600 hover:bg-primary-700 dark:bg-primary dark:hover:bg-primary/85"
          >
            <span class="whitespace-nowrap">E-Mail</span>
          </UButton>
          <UButton
            href="#training-und-anfahrt"
            aria-label="Training &amp; Anfahrt"
            trailing-icon="i-lucide-arrow-down"
            color="neutral"
            variant="outline"
            size="lg"
            class="px-4 whitespace-nowrap"
          >
            <span class="whitespace-nowrap">Training</span>
          </UButton>
        </div>
      </header>

      <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12">
        <section aria-labelledby="kontakt-verzeichnis" class="min-w-0">
          <h2 id="kontakt-verzeichnis" class="mb-3 text-xl font-semibold text-highlighted">
            Ansprechpersonen
          </h2>

          <div class="divide-y divide-default rounded-xl border border-default bg-default">
            <details
              v-for="group in contactGroups.filter(entry => entry.people.length)"
              :key="group.id"
              name="kontakt-gruppen"
              class="group"
            >
              <summary
                :id="`contact-group-${group.id}`"
                class="flex min-h-14 cursor-pointer scroll-mt-24 list-none items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-highlighted hover:bg-elevated/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-4 [&::-webkit-details-marker]:hidden"
              >
                <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <UIcon :name="group.icon" class="size-4.5" aria-hidden="true" />
                </span>
                <span class="flex-1">{{ group.title }}</span>
                <UIcon
                  name="i-lucide-chevron-down"
                  class="size-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </summary>

              <ul class="divide-y divide-default border-t border-default px-3 sm:px-4">
                <li
                  v-for="person in group.people"
                  :key="person.contact.email"
                  class="min-w-0 space-y-2 py-4"
                >
                  <UUser
                    :name="person.name"
                    :description="person.contact.role"
                    :avatar="{ src: person.avatar?.src, alt: person.name, loading: 'lazy', 'aria-hidden': true }"
                  >
                    <template #name>
                      <h3 class="font-sans">
                        {{ person.name }}
                      </h3>
                    </template>
                  </UUser>

                  <p class="text-sm leading-5 text-muted">
                    {{ person.contact.responsibilities.join(' · ') }}
                  </p>

                  <div class="flex min-w-0 items-center gap-1">
                    <ULink
                      :to="`mailto:${person.contact.email}`"
                      :aria-label="`E-Mail an ${person.name}: ${person.contact.email}`"
                      class="inline-flex min-w-0 items-start gap-1.5 rounded-sm text-sm leading-5 text-toned hover:text-highlighted focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <UIcon name="i-lucide-mail" class="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
                      <span class="min-w-0 underline decoration-muted underline-offset-3 [overflow-wrap:anywhere]">{{ person.contact.email }}</span>
                    </ULink>
                    <UTooltip :text="emailWasCopied(person.contact.email) ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
                      <UButton
                        :icon="emailWasCopied(person.contact.email) ? 'i-lucide-check' : 'i-lucide-copy'"
                        :color="emailWasCopied(person.contact.email) ? 'success' : 'neutral'"
                        variant="ghost"
                        size="sm"
                        class="size-8 shrink-0 justify-center"
                        :aria-label="`E-Mail-Adresse von ${person.name} kopieren: ${person.contact.email}`"
                        @click="copyEmail(person.contact.email)"
                      />
                    </UTooltip>
                  </div>
                </li>
              </ul>
            </details>
          </div>
        </section>

        <aside
          id="training-und-anfahrt"
          aria-labelledby="training-titel"
          tabindex="-1"
          class="scroll-mt-24 rounded-xl border border-default bg-elevated/55 px-4 py-4 focus-visible:outline-2 focus-visible:outline-primary sm:px-5 sm:py-5"
        >
          <h2 id="training-titel" class="flex items-center gap-2 text-lg font-semibold text-highlighted">
            <UIcon name="i-lucide-map-pin" class="size-5 shrink-0 text-primary" aria-hidden="true" />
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
