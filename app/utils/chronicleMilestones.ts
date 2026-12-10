export interface ChronicleMilestone {
  year: number
  title: string
  description: string
  path: string
}

// The year describes the event, not necessarily publication of the linked text.
export const chronicleMilestones: ChronicleMilestone[] = [
  {
    year: 1978,
    title: 'Der Verein wird gegründet',
    description: 'Gerfried Rauschenbusch stößt die Gründung der Schachfreunde an.',
    path: '/chronik/quellen/gerfried-rauschenbusch-2016',
  },
  {
    year: 2003,
    title: '25 Jahre Schach in Biberach',
    description: 'Zum Vereinsjubiläum treten 16 Mannschaften beim Einladungsturnier an.',
    path: '/chronik/quellen/ausgabe-2003-09-25',
  },
  {
    year: 2011,
    title: 'Der erste Biber-Jugend-Cup',
    description: '95 Kinder und Jugendliche spielen mit, davon 18 in der Altersklasse U8.',
    path: '/chronik/quellen/ausgabe-2011-04-11',
  },
  {
    year: 2012,
    title: 'Biberacher Schach-Sommer',
    description: '47 Spieler machen bei der Serie aus Blitz- und Schnellschachturnieren mit.',
    path: '/chronik/quellen/ausgabe-2012-09-11',
  },
  {
    year: 2019,
    title: 'Württembergischer Titel für die U14',
    description: 'Die U14 wird Mannschaftsmeister, die U16 holt den zweiten Platz.',
    path: '/chronik/berichte/biberach-holt-meistertitel',
  },
  {
    year: 2022,
    title: 'Internationale Unterländer Schachtage',
    description: 'Zur dritten Ausgabe kommen 193 Teilnehmende nach Heilbronn-Biberach.',
    path: '/chronik/quellen/unterlaender-schachtage-2022',
  },
  {
    year: 2024,
    title: 'Aufstieg in die Oberliga',
    description: 'Die Erste sichert sich mit einem 5:3 gegen Stuttgart-Wolfbusch den Aufstieg.',
    path: '/chronik/quellen/aufstieg-oberliga-2024',
  },
]
