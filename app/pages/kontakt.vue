<script setup lang="ts">
import { useTimeoutFn } from '@vueuse/core'
import { ContactDirectoryEntry, ContactTrainingTimes } from '#components'
import { overviewAction } from '~/utils/overviewAction'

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
  heroWash: 'overview',
})

const { data: page, error: pageError } = await usePageContent({
  collection: 'page',
  path: '/kontakt',
})
checkPageLoad(pageError.value)
const { data: users, error: directoryError } = await useAsyncData(
  'contact-directory',
  () => queryCollection('user').select('name', 'avatar', 'contact').all(),
)
checkPageLoad(directoryError.value)
const toast = useToast()
const copiedEmail = ref<string>()
const { start: resetCopied } = useTimeoutFn(() => {
  copiedEmail.value = undefined
}, 1500, { immediate: false })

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

async function copyEmail(email: string) {
  copiedEmail.value = undefined
  const id = 'contact-email-copy'
  try {
    await navigator.clipboard.writeText(email)
    copiedEmail.value = email
    resetCopied()
    toast.add({ id, title: 'E-Mail-Adresse kopiert', description: email, icon: 'i-ph-check-circle-duotone', color: 'success', duration: 2500 })
  }
  catch {
    toast.add({
      id,
      title: 'Kopieren nicht möglich',
      icon: 'i-lucide-info',
      description: 'Du kannst die E-Mail-Adresse direkt markieren und kopieren.',
      color: 'neutral',
    })
  }
}
</script>

<template>
  <NuxtLayout>
    <UContainer class="pb-14 sm:pb-20">
      <UPageHeader
        as="header"
        :title="header?.title || 'Kontakt'"
        description="Hier findest du die richtige Ansprechperson, unsere Trainingszeiten und den Weg zum Spiellokal."
        :ui="{
          root: 'py-8 sm:pt-16 sm:pb-10',
          container: 'grid gap-y-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-8',
          wrapper: 'contents',
          description: 'row-start-2 mt-0 max-w-prose text-base leading-7',
          links: 'row-start-3 mt-2 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-center',
        }"
      >
        <template #links>
          <UButton
            v-if="generalContact"
            v-bind="overviewAction"
            :to="`mailto:${generalContact}`"
            icon="i-lucide-mail"
            label="E-Mail"
            aria-label="E-Mail schreiben"
          />
          <UButton
            href="#training-und-anfahrt"
            aria-label="Training und Anfahrt"
            trailing-icon="i-lucide-arrow-down"
            color="neutral"
            variant="ghost"
            label="Training"
            class="lg:hidden"
          />
        </template>
      </UPageHeader>

      <div class="mt-6 space-y-8 sm:mt-8 sm:space-y-10">
        <section aria-labelledby="kontakt-verzeichnis" class="min-w-0">
          <h2 id="kontakt-verzeichnis" class="type-functional mb-3 text-xl font-semibold text-highlighted lg:mb-4 lg:text-2xl">
            Ansprechpersonen
          </h2>

          <div class="hidden space-y-8 lg:block">
            <section
              v-for="group in directoryGroups"
              :key="group.id"
              :aria-labelledby="`desktop-contact-${group.id}`"
            >
              <h3
                :id="`desktop-contact-${group.id}`"
                class="type-functional flex items-center gap-2.5 pb-2.5 text-sm leading-6 font-semibold text-toned"
              >
                <UIcon :name="group.icon" class="size-4 shrink-0 text-muted" aria-hidden="true" />
                {{ group.title }}
              </h3>
              <ul class="grid gap-3 lg:grid-cols-2">
                <ContactDirectoryEntry
                  v-for="person in group.people"
                  :key="person.contact.email"
                  :name="person.name"
                  :role="person.contact.role"
                  :email="person.contact.email"
                  :avatar="person.avatar?.src"
                  :responsibilities="person.contact.responsibilities"
                  :copied="copiedEmail === person.contact.email"
                  @copy="copyEmail"
                />
              </ul>
            </section>
          </div>

          <div class="divide-y divide-default lg:hidden">
            <details
              v-for="group in directoryGroups"
              :key="group.id"
              name="kontakt-gruppen"
              class="group"
            >
              <summary
                :id="`contact-group-${group.id}`"
                class="flex min-h-14 cursor-pointer scroll-mt-24 list-none items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-highlighted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:px-4 [&::-webkit-details-marker]:hidden"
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

              <ul class="grid gap-2 pb-3">
                <ContactDirectoryEntry
                  v-for="person in group.people"
                  :key="person.contact.email"
                  :name="person.name"
                  :role="person.contact.role"
                  :email="person.contact.email"
                  :avatar="person.avatar?.src"
                  :responsibilities="person.contact.responsibilities"
                  :copied="copiedEmail === person.contact.email"
                  @copy="copyEmail"
                />
              </ul>
            </details>
          </div>
        </section>
        <section
          id="training-und-anfahrt"
          aria-labelledby="training-titel"
          tabindex="-1"
          class="min-w-0 scroll-mt-24 rounded-xl focus-visible:outline-2 focus-visible:outline-primary"
        >
          <USeparator class="mb-6 sm:mb-8" />
          <h2 id="training-titel" class="type-functional mb-3 text-xl font-semibold text-highlighted lg:mb-4 lg:text-2xl">
            Training und Anfahrt
          </h2>
          <div class="grid gap-5 text-sm leading-6 text-muted md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-x-4">
            <section aria-labelledby="kontakt-training">
              <h3 id="kontakt-training" class="type-functional mb-2 text-base font-semibold text-highlighted">
                Training
              </h3>
              <ContactTrainingTimes />
            </section>
            <USeparator orientation="vertical" aria-hidden="true" class="hidden md:flex" />
            <section aria-labelledby="kontakt-spiellokal" class="border-t border-default pt-4 md:border-t-0 md:pt-0">
              <h3 id="kontakt-spiellokal" class="type-functional mb-2 text-base font-semibold text-highlighted">
                Spiellokal
              </h3>
              <HSnippet path="/snippets/spiellokal" :prose="false" />
            </section>
          </div>
        </section>
      </div>
    </UContainer>
  </NuxtLayout>
</template>
