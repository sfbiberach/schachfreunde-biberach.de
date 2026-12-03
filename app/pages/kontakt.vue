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
  () => queryCollection('user').select('name', 'contact').all(),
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

        <div class="mt-5 grid grid-cols-2 gap-2 sm:flex sm:gap-3">
          <UButton
            v-if="generalContact"
            :to="`mailto:${generalContact}`"
            aria-label="E-Mail schreiben"
            icon="i-lucide-mail"
            size="lg"
            class="min-h-12 min-w-0 justify-center bg-primary-600 px-2.5 whitespace-nowrap hover:bg-primary-700 sm:px-4 dark:bg-primary dark:hover:bg-primary/85"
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
            class="min-h-12 min-w-0 justify-center px-2.5 whitespace-nowrap sm:px-4"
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
                  class="grid min-w-0 gap-0.5 pt-3 pb-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:py-3"
                >
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                      <h3 class="contact-name text-sm leading-5 font-medium text-highlighted">
                        {{ person.name }}
                      </h3>
                      <p class="text-sm leading-5 text-muted">
                        {{ person.contact.role }}
                      </p>
                    </div>
                    <p class="mt-1 text-sm leading-5 text-toned">
                      {{ person.contact.responsibilities.join(' · ') }}
                    </p>
                  </div>

                  <div class="flex min-w-0 items-center gap-1 sm:justify-end">
                    <ULink
                      :to="`mailto:${person.contact.email}`"
                      :aria-label="`E-Mail an ${person.name}: ${person.contact.email}`"
                      class="inline-flex min-h-11 items-center gap-1.5 rounded-md pr-2 text-sm font-medium whitespace-nowrap text-toned underline-offset-4 hover:text-highlighted hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <UIcon name="i-lucide-mail" class="size-4 shrink-0" aria-hidden="true" />
                      <span>E-Mail</span>
                    </ULink>
                    <UTooltip :text="emailWasCopied(person.contact.email) ? 'Kopiert' : 'E-Mail-Adresse kopieren'">
                      <UButton
                        :icon="emailWasCopied(person.contact.email) ? 'i-lucide-check' : 'i-lucide-copy'"
                        :color="emailWasCopied(person.contact.email) ? 'success' : 'neutral'"
                        variant="ghost"
                        size="sm"
                        class="size-11 shrink-0 justify-center"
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

<style scoped>
.contact-name {
  font-family: var(--font-sans);
}
</style>
