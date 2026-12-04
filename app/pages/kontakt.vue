<script setup lang="ts">
import { ContactDirectoryEntry, ContactTrainingTimes } from '#components'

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

const directoryGroups = computed(() => contactGroups.value.filter(group => group.people.length))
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
    <UContainer class="pb-14 sm:pb-20">
      <header class="max-w-xl pt-8 pb-9 sm:pt-12 sm:pb-12 lg:max-w-prose lg:pt-14 lg:pb-14">
        <h1 class="text-4xl font-semibold tracking-tight text-highlighted sm:text-5xl">
          {{ header?.title || 'Kontakt' }}
        </h1>
        <p class="mt-2 text-base leading-7 text-muted">
          Hier findest du die richtige Ansprechperson, unsere Trainingszeiten und den Weg zum Spiellokal.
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
            class="px-4 whitespace-nowrap lg:hidden"
          >
            <span class="whitespace-nowrap">Training</span>
          </UButton>
        </div>
      </header>

      <div class="grid items-start gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)] lg:gap-10 xl:gap-12">
        <section aria-labelledby="kontakt-verzeichnis" class="min-w-0">
          <h2 id="kontakt-verzeichnis" class="mb-3 text-xl font-semibold text-highlighted lg:mb-4 lg:text-2xl">
            Ansprechpersonen
          </h2>

          <div class="hidden space-y-7 lg:block">
            <section
              v-for="group in directoryGroups"
              :key="group.id"
              :aria-labelledby="`desktop-contact-${group.id}`"
            >
              <h3
                :id="`desktop-contact-${group.id}`"
                class="flex items-center gap-2.5 border-b border-default pb-2.5 font-sans! text-sm leading-6 font-semibold text-toned"
              >
                <UIcon :name="group.icon" class="size-4 shrink-0 text-muted" aria-hidden="true" />
                {{ group.title }}
              </h3>
              <ul class="divide-y divide-default">
                <ContactDirectoryEntry
                  v-for="person in group.people"
                  :key="person.contact.email"
                  :name="person.name"
                  :role="person.contact.role"
                  :email="person.contact.email"
                  :avatar="person.avatar?.src"
                  :responsibilities="person.contact.responsibilities"
                  :copied="emailWasCopied(person.contact.email)"
                  @copy="copyEmail"
                />
              </ul>
            </section>
          </div>

          <div class="divide-y divide-default rounded-xl border border-default bg-default lg:hidden">
            <details
              v-for="group in directoryGroups"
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
                <ContactDirectoryEntry
                  v-for="person in group.people"
                  :key="person.contact.email"
                  :name="person.name"
                  :role="person.contact.role"
                  :email="person.contact.email"
                  :avatar="person.avatar?.src"
                  :responsibilities="person.contact.responsibilities"
                  :copied="emailWasCopied(person.contact.email)"
                  @copy="copyEmail"
                />
              </ul>
            </details>
          </div>
        </section>

        <aside
          id="training-und-anfahrt"
          aria-labelledby="training-titel"
          tabindex="-1"
          class="min-w-0 scroll-mt-24 rounded-xl focus-visible:outline-2 focus-visible:outline-primary xl:sticky xl:top-24"
        >
          <h2 id="training-titel" class="mb-3 text-xl font-semibold text-highlighted lg:mb-4 lg:text-2xl">
            Training & Anfahrt
          </h2>
          <UCard
            class="lg:contents"
            :ui="{ body: 'px-4 py-3 sm:px-5 sm:py-4 lg:contents' }"
          >
            <HSnippet
              path="/snippets/training"
              :prose="false"
              :components="{ TrainingTimes: ContactTrainingTimes }"
              class="space-y-1 text-sm leading-6 text-muted lg:space-y-2 lg:text-toned lg:[&_h3]:border-b lg:[&_h3]:border-default lg:[&_h3]:pb-2.5 lg:[&_h3]:font-sans! lg:[&_h3]:text-sm lg:[&_h3]:leading-6 lg:[&_h3]:font-semibold lg:[&_h3]:text-toned lg:[&_h3:not(:first-child)]:border-t-0 lg:[&_h3:first-child]:mt-0 lg:[&_h3:not(:first-child)]:mt-4 lg:[&_h3:not(:first-child)]:pt-0 [&_h3]:font-sans [&_h3]:font-medium [&_h3]:text-highlighted [&_h3:not(:first-child)]:mt-3 [&_h3:not(:first-child)]:border-t [&_h3:not(:first-child)]:border-default [&_h3:not(:first-child)]:pt-3"
            />
          </UCard>
        </aside>
      </div>
    </UContainer>
  </NuxtLayout>
</template>
