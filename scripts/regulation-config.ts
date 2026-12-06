export type RegulationConfig = {
  code: `M-${string}`
  wikidexPage: string
  wikidexUrl: string
  officialUrl: string
  baselineCode?: `M-${string}`
  minimumNewSpecies?: number
  minimumEntries: number
  minimumMegas: number
  allowedRemovals?: string[]
}

const regulations = {
  'M-B': {
    code: 'M-B',
    minimumEntries: 310,
    minimumMegas: 75,
    wikidexPage: 'Reglamento M-B',
    wikidexUrl: 'https://www.wikidex.net/wiki/Reglamento_M-B',
    officialUrl: 'https://champions-news.pokemon-home.com/en/page/776.html',
  },
  'M-C': {
    code: 'M-C',
    minimumEntries: 336,
    minimumMegas: 75,
    wikidexPage: 'Reglamento M-C',
    wikidexUrl: 'https://www.wikidex.net/wiki/Reglamento_M-C',
    officialUrl: 'https://champions-news.pokemon-home.com/en/page/816.html',
    baselineCode: 'M-B',
    minimumNewSpecies: 26,
  },
  'M-D': {
    code: 'M-D',
    minimumEntries: 349,
    minimumMegas: 84,
    wikidexPage: 'Reglamento M-D',
    wikidexUrl: 'https://www.wikidex.net/wiki/Reglamento_M-D',
    officialUrl: 'https://news.pokemon-home.com/en/page/878.html',
    baselineCode: 'M-B',
    minimumNewSpecies: 26,
  },
} satisfies Record<string, RegulationConfig>

export const getRegulationConfig = (code: string): RegulationConfig => {
  const regulation = regulations[code as keyof typeof regulations]
  if (!regulation) throw new Error(`Reglamento no configurado: ${code}. Añádelo a scripts/regulation-config.ts.`)
  return regulation
}
