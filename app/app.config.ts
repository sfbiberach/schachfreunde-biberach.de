import type { ButtonProps, CommandPaletteGroup, ContentSearchLink } from '@nuxt/ui'
import type { AriaAttributes } from 'vue'

export default defineAppConfig({
  app: {
    publicOrigin: 'https://www.schachfreunde-biberach.de',
    meta: {
      copyright: {
        copyrightYear: new Date().getFullYear(),
        copyrightHolder: 'Schachfreunde Heilbronn-Biberach 1978 e. V.',
      },
      socials: [
        {
          'icon': 'i-simple-icons-instagram',
          'aria-label': 'Schachfreunde Heilbronn-Biberach auf Instagram',
          'color': 'neutral' as const,
          'variant': 'ghost' as const,
          'to': 'https://www.instagram.com/schachfreundeheilbronnbiberach',
          'target': '_blank',
        },
        {
          'icon': 'i-simple-icons-facebook',
          'aria-label': 'Schachfreunde Heilbronn-Biberach auf Facebook',
          'color': 'neutral' as const,
          'variant': 'ghost' as const,
          'to': 'https://www.facebook.com/Schachfreunde.HN.Biberach',
          'target': '_blank',
        },
        {
          'icon': 'i-simple-icons-github',
          'aria-label': 'Schachfreunde Heilbronn-Biberach auf GitHub',
          'color': 'neutral' as const,
          'variant': 'ghost' as const,
          'to': 'https://github.com/sfbiberach',
          'target': '_blank',
        },
      ] as (ButtonProps & AriaAttributes)[],
      github: {
        repo: 'sfbiberach/schachfreunde-biberach.de',
        branch: 'main',
        dir: 'content',
      },
    },

    overviewHero: {
      title: 'max-sm:text-4xl',
      wrapper: 'text-start',
      description: 'text-pretty',
      links: 'justify-start',
    },

    blogFilters: {
      size: 'sm' as const,
      category: {
        color: 'neutral' as const,
        ui: { base: 'rounded-full' },
        active: { variant: 'soft' as const, class: 'text-highlighted' },
        inactive: { variant: 'ghost' as const, class: 'text-muted' },
      },
      field: { base: 'ring-default' },
      emptyValue: 'text-muted',
    },

    icons: {
      article: 'i-ph-newspaper',
      team: 'i-ph-castle-turret',
      tournament: 'i-ph-trophy',
    },

    links: {
      header: [
        {
          label: 'Blog',
          icon: 'i-ph-newspaper',
          to: '/blog',
        },
        {
          label: 'Mannschaften',
          icon: 'i-ph-castle-turret-duotone',
          to: '/mannschaften',
        },
        {
          label: 'Turniere',
          icon: 'i-ph-trophy-duotone',
          to: '/turniere',
        },
        {
          label: 'Kontakt',
          icon: 'i-ph-envelope-simple-duotone',
          to: '/kontakt',
        },
      ],
      footer: [
        {
          label: 'Homepage',
          children: [
            {
              label: 'Startseite',
              to: '/',
              icon: 'i-ph-house-duotone',
            },
            {
              label: 'Blog',
              to: '/blog',
              icon: 'i-ph-newspaper',
            },
            {
              label: 'Mannschaften',
              to: '/mannschaften',
              icon: 'i-ph-castle-turret-duotone',
            },
            {
              label: 'Spielplan',
              to: '/spielplan',
              icon: 'i-lucide-calendar-days',
            },
            {
              label: 'Turniere',
              to: '/turniere',
              icon: 'i-ph-trophy-duotone',
            },
            {
              label: 'Kontakt',
              to: '/kontakt',
              icon: 'i-ph-envelope-simple-duotone',
            },
          ],
        },
        {
          label: 'Rechtliches',
          children: [
            {
              label: 'Impressum',
              to: '/impressum',
              icon: 'i-ph-file-text-duotone',
            },
            {
              label: 'Datenschutz',
              to: '/datenschutz',
              icon: 'i-ph-shield-duotone',
            },
          ],
        },
        {
          label: 'Externe Links',
          children: [
            {
              label: 'Unterländer Schachtage',
              to: 'https://www.unterlaender-schachtage.de/',
              target: '_blank',
              icon: 'i-ph-crown-duotone',
            },

            {
              label: 'Aktuelle DWZ-Liste',
              to: 'https://schach.in/zahlen/C0652/',
              target: '_blank',
              icon: 'i-ph-chart-bar-duotone',
            },
            {
              label: 'Google Vereinskalender',
              to: 'https://calendar.google.com/calendar/embed?src=dimi.triantafillidis%40web.de&ctz=Europe%2FBerlin',
              target: '_blank',
              icon: 'i-ph-calendar-duotone',
            },
          ],
        },
      ],
    },

    search: {
      title: 'Suche',
      description: 'Durchsuche die Inhalte der Schachfreunde Heilbronn-Biberach.',
      placeholder: 'Inhalte durchsuchen …',
      resultLimit: 25,
      error: {
        title: 'Suche nicht verfügbar',
        description: 'Der Suchindex konnte nicht geladen werden.',
        retryLabel: 'Erneut versuchen',
      },
      collections: [
        { name: 'page' },
        { name: 'content' },
        {
          name: 'article',
          where: [{ field: 'published', operator: '=', value: true }],
          order: { field: 'date', direction: 'DESC' },
        },
        {
          name: 'team',
          where: [{ field: 'published', operator: '=', value: true }],
        },
        {
          name: 'tournament',
          where: [{ field: 'published', operator: '=', value: true }],
        },
      ],
      links: [
        {
          label: 'Startseite',
          description: 'Verein und Training',
          to: '/',
          icon: 'i-ph-house-duotone',
        },
        {
          label: 'Blog',
          description: 'Berichte und Neuigkeiten',
          to: '/blog',
          icon: 'i-ph-newspaper',
        },
        {
          label: 'Mannschaften',
          description: 'Spielplan und Tabellen',
          to: '/mannschaften',
          icon: 'i-ph-castle-turret-duotone',
        },
        {
          label: 'Spielplan',
          description: 'Termine und Ergebnisse',
          to: '/spielplan',
          icon: 'i-lucide-calendar-days',
        },
        {
          label: 'Turniere',
          description: 'Termine und Formate',
          to: '/turniere',
          icon: 'i-ph-trophy-duotone',
        },
        {
          label: 'Kontakt',
          description: 'E-Mail und Anfahrt',
          to: '/kontakt',
          icon: 'i-ph-envelope-simple-duotone',
        },
      ] satisfies ContentSearchLink[],
      groups: [
        {
          id: 'legal-search',
          label: 'Rechtliches',
          items: [
            {
              label: 'Impressum',
              to: '/impressum',
              icon: 'i-ph-file-text-duotone',
            },
            {
              label: 'Datenschutz',
              to: '/datenschutz',
              icon: 'i-ph-shield-duotone',
            },
          ],
        },
        {
          id: 'external-search',
          label: 'Externe Links',
          items: [
            {
              label: 'Unterländer Schachtage',
              to: 'https://www.unterlaender-schachtage.de/',
              target: '_blank',
              icon: 'i-ph-crown-duotone',
            },
            {
              label: 'Aktuelle DWZ-Liste',
              to: 'https://schach.in/zahlen/C0652/',
              target: '_blank',
              icon: 'i-ph-chart-bar-duotone',
            },
            {
              label: 'Google Vereinskalender',
              to: 'https://calendar.google.com/calendar/embed?src=dimi.triantafillidis%40web.de&ctz=Europe%2FBerlin',
              target: '_blank',
              icon: 'i-ph-calendar-duotone',
            },
          ],
        },
      ] satisfies CommandPaletteGroup[],
    },

    date: {
      locale: 'de',
      options: {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      },
    },

    toc: {
      title: 'Inhaltsverzeichnis',
    },
  },

  variants: {
    copyButton: {
      config: {
        copyButton: {
          label: 'URL kopieren',
          successLabel: 'Link in Zwischenablage kopiert',
        },
      },
    },
    separator: {
      config: {
        separator: {
          buttons: [
            { action: 'github-edit' as const, icon: 'i-lucide-pen', label: 'Artikel bearbeiten', target: '_blank' },
            { action: 'report-github-issue' as const, icon: 'i-ph-warning-circle', label: 'Fehler melden', target: '_blank' },
          ],
          separator: '·',
        },
      },
    },
    article: {
      config: {
        categories: {
          Jugend: {
            label: 'Jugend',
            color: 'jugend',
          },
          Mannschaft: {
            label: 'Mannschaft',
            color: 'mannschaft',
          },
          Verein: {
            label: 'Verein',
            color: 'verein',
          },
        },
        breadcrumbs: [
          {
            label: 'Blog',
            to: '/blog',
            icon: 'i-ph-newspaper',
          },
        ],
        backButton: {
          label: 'Zurück zum Blog',
        },
        list: {
          labelAll: 'Alle',
          noResultsMessage: 'Keine Berichte gefunden.',
        },
      },
    },
    team: {
      config: {
        query: { order: { field: 'teamOrder', direction: 'ASC' } },
        breadcrumbs: [
          {
            label: 'Mannschaften',
            to: '/mannschaften',
            icon: 'i-ph-castle-turret',
          },
        ],
        backButton: {
          label: 'Zurück zu den Mannschaften',
          icon: 'i-ph-arrow-left',
        },
        list: {
          labelAll: 'Alle',
          noResultsMessage: 'Keine Mannschaften gefunden.',
        },
      },
    },
    tournament: {
      config: {
        breadcrumbs: [
          {
            label: 'Turniere',
            to: '/turniere',
            icon: 'i-ph-trophy',
          },
        ],
        backButton: {
          label: 'Zurück zur Übersicht',
          icon: 'i-ph-arrow-left',
        },
        list: {
          labelAll: 'Alle',
          noResultsMessage: 'Keine Turniere gefunden.',
        },
      },
    },
  },

  theme: {
    radius: 0.2,
    blackAsPrimary: false,
  },

  ui: {
    colors: {
      primary: 'verein',
      neutral: 'zinc',
      jugend: 'orange',
      mannschaft: 'green',
      verein: 'blue',
    },
    alert: {
      compoundVariants: [
        { color: 'neutral', variant: 'subtle', class: { root: 'ring-default' } },
      ],
    },
    button: {
      compoundVariants: [
        { color: 'neutral', variant: ['outline', 'subtle'], class: { base: 'ring-default' } },
      ],
    },
    contentToc: {
      defaultVariants: {
        highlight: true,
        highlightVariant: 'circuit',
      },
      slots: {
        indicatorActive: 'motion-reduce:transition-none',
      },
    },
    pageHeader: {
      slots: {
        title: 'type-display',
      },
    },
    pageHero: {
      slots: {
        container: 'py-10 sm:py-20 lg:py-20',
        title: 'type-display sm:text-5xl',
      },
    },
    footer: {
      slots: {
        root: '[&_h3]:font-sans',
        top: 'border-b border-default',
      },
    },
  },

  newsletter: {
    visible: false,
    label: 'Abboniere unseren Newsletter',
    description: 'Bleibe auf dem Laufenden über neue Beiträge, Veranstaltungen und mehr.',
    placeholder: 'deine-email@domain.com',
    buttonText: 'Abonnieren',
  },
})
