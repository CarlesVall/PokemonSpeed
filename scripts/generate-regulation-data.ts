import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { validateRegulationCatalog } from './regulation-validation.ts'
import { POKEMON_TYPES, type PokemonEntry } from '../src/data/types.ts'
import { createRegulationCatalog } from './catalog-shared.ts'
import { getRegulationConfig } from './regulation-config.ts'

type RawEntry = { rawName: string; imageFile: string; isMega: boolean; occurrence: number }
type Page = { title: string; missing?: boolean; revisions?: Array<{ slots: { main: { content: string } } }> }
type ImagePage = { title: string; imageinfo?: Array<{ url: string }> }
type Catalog = { pokemon: PokemonEntry[] }

const api = (params: Record<string, string>) =>
  `https://www.wikidex.net/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'revisions', rvprop: 'content', rvslots: 'main', ...params })}`
const clean = (value: string) => value.replace(/[\u200B\uFEFF]/g, '').trim()
const slug = (value: string) => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const pause = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds))
const catalogPath = (code: string) => resolve(`src/data/pokemon-${code.replace('-', '').toLowerCase()}.json`)

const specialForms: Record<string, Array<{ displayName: string; section: string }>> = {
  meowstic: [{ displayName: 'Meowstic (Macho)', section: 'Meowstic macho' }, { displayName: 'Meowstic (Hembra)', section: 'Meowstic hembra' }],
  gourgeist: [
    { displayName: 'Gourgeist (Variante Mediana)', section: 'Gourgeist forma mediana' },
    { displayName: 'Gourgeist (Variante Pequeña)', section: 'Gourgeist forma pequeña' },
    { displayName: 'Gourgeist (Variante Grande)', section: 'Gourgeist forma grande' },
    { displayName: 'Gourgeist (Variante Enorme)', section: 'Gourgeist forma enorme' },
  ],
  basculegion: [{ displayName: 'Basculegion (Macho)', section: 'Basculegion macho' }, { displayName: 'Basculegion (Hembra)', section: 'Basculegion hembra' }],
  lycanroc: [
    { displayName: 'Lycanroc (Forma Diurna)', section: '' },
    { displayName: 'Lycanroc (Forma Nocturna)', section: '' },
    { displayName: 'Lycanroc (Forma Crepuscular)', section: '' },
  ],
  maushold: [
    { displayName: 'Maushold (Familia de Cuatro)', section: '' },
    { displayName: 'Maushold (Familia de Tres)', section: '' },
  ],
  greninja: [{ displayName: 'Greninja', section: 'Greninja' }, { displayName: 'Greninja (Fuerte Afecto)', section: 'Greninja' }],
  tatsugiri: [
    { displayName: 'Tatsugiri (Forma Curvada)', section: '' },
    { displayName: 'Tatsugiri (Forma Lánguida)', section: '' },
    { displayName: 'Tatsugiri (Forma Recta)', section: '' },
  ],
  'mega-tatsugiri': [
    { displayName: 'Mega-Tatsugiri (Forma Curvada)', section: '' },
    { displayName: 'Mega-Tatsugiri (Forma Lánguida)', section: '' },
    { displayName: 'Mega-Tatsugiri (Forma Recta)', section: '' },
  ],
}

// Excepciones contrastadas para formas que WikiDex no expone con la estadística esperada.
const speedOverrides: Record<string, number> = {
  gourgeist: 84, 'gourgeist-2': 99, 'gourgeist-3': 69, 'gourgeist-4': 54,
  'mega-raichu-x': 110, 'mega-alakazam': 150, 'mega-starmie': 120,
  'mega-pinsir': 105, 'mega-scizor': 75, 'mega-heracross': 75,
  'mega-sableye': 20, 'mega-medicham': 100, 'mega-manectric': 135,
  'mega-sharpedo': 105, 'mega-camerupt': 20, 'mega-banette': 75,
  'mega-lopunny': 135, 'mega-abomasnow': 30, 'mega-gallade': 110,
  'mega-meowstic': 124, 'mega-crabominable': 33, 'mega-glimmora': 101,
  'tatsugiri': 82, 'tatsugiri-2': 82, 'tatsugiri-3': 82,
  'mega-tatsugiri': 92, 'mega-tatsugiri-2': 92, 'mega-tatsugiri-3': 92,
}

const typeOverrides: Record<string, string[]> = {
  'tauros-de-paldea-combatiente': ['Lucha'],
  'tauros-de-paldea-ardiente': ['Lucha', 'Fuego'],
  'tauros-de-paldea-acuatica': ['Lucha', 'Agua'],
  'floette-eterna': ['Hada'], 'mega-floette': ['Hada'],
  'mega-charizard-x': ['Fuego', 'Dragón'], 'rotom-calor': ['Eléctrico', 'Fuego'],
  'rotom-lavado': ['Eléctrico', 'Agua'], 'rotom-frio': ['Eléctrico', 'Hielo'],
  'rotom-ventilador': ['Eléctrico', 'Volador'], 'rotom-corte': ['Eléctrico', 'Planta'],
}

function formName(displayName: string, isMega: boolean) {
  const named = displayName.match(/\(([^)]+)\)/)?.[1]
  if (named) return named
  if (isMega) return 'Mega'
  const regional = displayName.match(/\bde (Alola|Galar|Hisui|Paldea)\b(.*)$/)
  if (regional) return `${regional[1]}${regional[2]}`.trim()
  const rotom = displayName.match(/^Rotom (.+)$/)
  if (rotom) return rotom[1]
  return null
}

const argument = (name: string) => {
  const index = process.argv.indexOf(name)
  return index < 0 ? undefined : process.argv[index + 1]
}

async function queryPages(titles: string[]) {
  const response = await fetch(api({ titles: titles.join('|') }))
  if (!response.ok) throw new Error(`WikiDex respondió ${response.status}.`)
  const payload = await response.json() as { query?: { pages?: Page[] } }
  return payload.query?.pages ?? []
}

async function getAllPages(titles: string[]) {
  const result = new Map<string, string>()
  for (let index = 0; index < titles.length; index += 45) {
    for (const page of await queryPages(titles.slice(index, index + 45))) {
      const content = page.revisions?.[0]?.slots.main.content
      if (!page.missing && content) result.set(page.title, content)
    }
  }
  return result
}

export function entries(source: string, isMega: boolean): RawEntry[] {
  const occurrences = new Map<string, number>()
  return [...source.matchAll(/\{\{Pokémon tipo\|Pokémon\s*=\s*([^|}]+)\|IMG\s*=\s*([^|}]+)/g)].map((found) => {
    const rawName = clean(found[1]); const key = slug(rawName)
    const occurrence = (occurrences.get(key) ?? 0) + 1
    occurrences.set(key, occurrence)
    return { rawName, imageFile: clean(found[2]), isMega, occurrence }
  })
}

function between(source: string, start: string, end: string) {
  const from = source.indexOf(start); const to = source.indexOf(end)
  if (from < 0 || to < 0 || to <= from) throw new Error('No se localizaron las listas de Pokémon permitidos y megaevoluciones.')
  return source.slice(from, to)
}

export function speed(source: string, sectionName?: string) {
  // Keep each heading's body bounded: never borrow a stat from another form.
  const pageHeadings = [...source.matchAll(/^(={2,6})\s*(.*?)\s*\1\s*$/gm)]
  const combat = pageHeadings.find((heading) => heading[1] === '==' && heading[2].trim() === 'Características de combate')
  const nextSection = combat && pageHeadings.find((heading) => heading.index! > combat.index! && heading[1] === '==')
  const scoped = combat ? source.slice(combat.index! + combat[0].length, nextSection?.index ?? source.length) : source
  const headings = [...scoped.matchAll(/^(={2,6})\s*(.*?)\s*\1\s*$/gm)]
  const sections = headings.filter((heading) => heading[2].trim() === sectionName)
  const label = sectionName ? `Las [[características]] de ${sectionName} son:` : ''
  const labelIndex = sectionName ? scoped.toLocaleLowerCase('es').indexOf(label.toLocaleLowerCase('es')) : -1
  const allValues = [...scoped.matchAll(/^\|\s*Velocidad\s*=\s*(\d+)\s*$/gm)]
  if (sectionName && (sections.length > 1 || (sections.length === 0 && labelIndex < 0 && allValues.length !== 1))) throw new Error(`Sección de velocidad ausente o ambigua: ${sectionName}.`)
  const heading = sections[0]
  const eraHeading = (name: string) => /^(?:A partir de|De la |De primera |Hasta la |Desde la )/i.test(name.trim())
  const nextHeading = heading && headings.find((next) => next.index! > heading.index! && next[1].length <= heading[1].length && !eraHeading(next[2]))
  const target = heading
    ? scoped.slice(heading.index! + heading[0].length, nextHeading?.index ?? scoped.length)
    : labelIndex >= 0 ? scoped.slice(labelIndex + label.length, scoped.indexOf('}}', labelIndex) + 2) : scoped
  const values = [...target.matchAll(/^\|\s*Velocidad\s*=\s*(\d+)\s*$/gm)]
  if (new Set(values.map((value) => value[1])).size > 1) {
    const currentHeading = [...target.matchAll(/^(={3,6})\s*A partir de [^=\n]+?\s*\1\s*$/gm)][0]
    if (currentHeading) {
      const next = [...target.matchAll(/^(={3,6})\s*.*?\s*\1\s*$/gm)]
        .find((candidate) => candidate.index! > currentHeading.index! && candidate[1].length <= currentHeading[1].length)
      const current = target.slice(currentHeading.index! + currentHeading[0].length, next?.index ?? target.length)
      const currentValues = [...current.matchAll(/^\|\s*Velocidad\s*=\s*(\d+)\s*$/gm)]
      if (currentValues.length && new Set(currentValues.map((value) => value[1])).size === 1) return Number(currentValues[0][1])
    }
  }
  if (!values.length || new Set(values.map((value) => value[1])).size !== 1) throw new Error(`Velocidad ausente o ambigua${sectionName ? ` en ${sectionName}` : ''}.`)
  return Number(values[0][1])
}

function types(source: string, id: string) {
  const override = typeOverrides[id]
  if (override) return override
  const first = source.match(/^\|\s*tipo1\s*=\s*([^\r\n]+)/im)?.[1]?.trim()
  const second = source.match(/^\|\s*tipo2\s*=\s*([^\r\n]+)/im)?.[1]?.trim()
  const resolved = first ? [first, ...(second ? [second] : [])]
    .map((type) => POKEMON_TYPES.find((allowed) => allowed.toLocaleLowerCase('es') === type.toLocaleLowerCase('es')) ?? type) : []
  if (!resolved.length || resolved.some((type) => !POKEMON_TYPES.includes(type as typeof POKEMON_TYPES[number]))) {
    throw new Error(`Tipos no válidos para ${id}: ${resolved.join(', ') || 'ninguno'}.`)
  }
  return resolved
}

function dex(source: string) {
  const found = source.match(/^\|\s*númeronacional\s*=\s*(\d+)\s*$/m)
  return found ? Number(found[1]) : undefined
}

function redirect(source: string) {
  const found = source.match(/^#(?:REDIRECT|REDIRECCIÓN)\s*\[\[([^#\]]+)(?:#([^\]]+))?\]\]/im)
  return found ? { page: clean(found[1]), section: clean(found[2] ?? '') } : undefined
}

async function imageUrls(filenames: string[]) {
  const result = new Map<string, string>()
  for (let index = 0; index < filenames.length; index += 30) {
    const titles = filenames.slice(index, index + 30).map((filename) => `Archivo:${filename}`).join('|')
    let payload: { query?: { pages?: ImagePage[] } } | undefined
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetch(`https://www.wikidex.net/api.php?${new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', prop: 'imageinfo', iiprop: 'url', titles })}`)
      if (response.ok) {
        payload = await response.json() as { query?: { pages?: ImagePage[] } }
        break
      }
      if (response.status !== 429 || attempt === 4) throw new Error(`WikiDex respondió ${response.status} al resolver imágenes.`)
      await pause(1600 * (attempt + 1))
    }
    if (!payload) throw new Error('WikiDex no devolvió información de imágenes.')
    for (const page of payload.query?.pages ?? []) {
      const url = page.imageinfo?.[0]?.url
      if (url) result.set(page.title.replace(/^Archivo:/, ''), url)
    }
    await pause(250)
  }
  return result
}

function report(previous: PokemonEntry[], next: PokemonEntry[]) {
  const before = new Map(previous.map((entry) => [entry.id, entry]))
  const after = new Map(next.map((entry) => [entry.id, entry]))
  const added = next.filter((entry) => !before.has(entry.id)).map((entry) => entry.id)
  const removed = previous.filter((entry) => !after.has(entry.id)).map((entry) => entry.id)
  const changed = next.filter((entry) => {
    const old = before.get(entry.id)
    return old && (old.baseStats.speed !== entry.baseStats.speed || old.types.join('/') !== entry.types.join('/') || old.isMega !== entry.isMega)
  }).map((entry) => entry.id)
  const describe = (items: string[]) => items.length ? `${items.length} (${items.slice(0, 80).join(', ')}${items.length > 80 ? ', …' : ''})` : '0'
  console.log(`Cambios: altas ${describe(added)} · bajas ${describe(removed)} · modificados ${describe(changed)}.`)
}

export async function main() {
  const code = argument('--code')
  if (!code) throw new Error('Uso: npm run update:regulation -- --code M-D [--write]')
  const config = getRegulationConfig(code)
  const outputPath = catalogPath(config.code)
  const [regulation] = await queryPages([config.wikidexPage])
  const source = regulation.revisions?.[0]?.slots.main.content
  if (!source) throw new Error(`No se pudo cargar ${config.wikidexPage}.`)

  const species = entries(between(source, '=== Pokémon permitidos ===', '=== Megaevoluciones permitidas ==='), false)
  const megas = entries(between(source, '=== Megaevoluciones permitidas ===', '== Torneos =='), true)
  const listed = [...species, ...megas]
  const directPages = await getAllPages([...new Set(listed.map((entry) => entry.rawName))])
  const redirectTargets = [...new Set([...directPages.values()].flatMap((text) => {
    const target = redirect(text)
    return target ? [target.page] : []
  }))]
  const targetPages = await getAllPages(redirectTargets)
  const images = await imageUrls([...new Set(listed.map((entry) => entry.imageFile))])
  const baseline = config.baselineCode
    ? (JSON.parse(await readFile(catalogPath(config.baselineCode), 'utf8')) as Catalog).pokemon
    : []
  const knownEntries = new Map(baseline.map((entry) => [entry.id, entry]))

  const catalog = listed.map((entry): PokemonEntry => {
    const direct = directPages.get(entry.rawName)
    if (!direct) throw new Error(`Página no encontrada: ${entry.rawName}.`)
    const target = redirect(direct); const pageTitle = target?.page ?? entry.rawName
    const content = target ? targetPages.get(pageTitle) : direct
    if (!content) throw new Error(`Destino no encontrado: ${pageTitle}.`)
    const rawId = `${slug(entry.rawName)}${entry.occurrence > 1 ? `-${entry.occurrence}` : ''}`
    const id = ({ 'lycanroc-2': 'lycanroc-nocturno', 'lycanroc-3': 'lycanroc-crepuscular' } as Record<string, string>)[rawId] ?? rawId
    const special = specialForms[slug(entry.rawName)]?.[entry.occurrence - 1]
    const displayName = special?.displayName ?? entry.rawName
    const known = knownEntries.get(id)
    let baseSpeed: number
    try {
      const requestedSection = special?.section ?? target?.section ?? entry.rawName
      baseSpeed = speedOverrides[id] ?? known?.baseStats.speed ?? speed(content, requestedSection)
    } catch (error) {
      throw new Error(`No se pudo leer la velocidad de ${displayName} (${pageTitle}${target?.section ? `#${target.section}` : ''}): ${error instanceof Error ? error.message : String(error)}`)
    }
    const dexNumber = dex(content); const imageUrl = images.get(entry.imageFile)
    if (baseSpeed === undefined || dexNumber === undefined || !imageUrl) throw new Error(`Datos incompletos: ${displayName}.`)
    return {
      id, dexNumber, displayName,
      form: formName(displayName, entry.isMega),
      baseStats: { speed: baseSpeed }, types: typeOverrides[id] ?? known?.types ?? types(content, id), isMega: entry.isMega,
      assets: {
        wikidexPageUrl: `https://www.wikidex.net/wiki/${encodeURIComponent(pageTitle.replace(/ /g, '_'))}`,
        imageUrl, imageAlt: `Ilustración de ${displayName} en WikiDex`,
      },
    }
  })
  if (new Set(catalog.map((entry) => entry.id)).size !== catalog.length) throw new Error('Hay IDs duplicados.')

  let previous: PokemonEntry[] = []
  try { previous = (JSON.parse(await readFile(outputPath, 'utf8')) as Catalog).pokemon } catch (error: unknown) {
    if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') throw error
  }
  console.log(`${config.code}: ${species.length} especies/formas + ${megas.length} megas = ${catalog.length} entradas.`)
  report(previous, catalog)
  if (baseline.length) {
    console.log(`Comparación con ${config.baselineCode}:`)
    report(baseline, catalog)
    const knownSpecies = new Set(baseline.filter((entry) => !entry.isMega).map((entry) => entry.dexNumber))
    console.log(`Especies nuevas: ${new Set(catalog.filter((entry) => !entry.isMega && !knownSpecies.has(entry.dexNumber)).map((entry) => entry.dexNumber)).size}.`)
  }
  console.log(`Fuentes: lista ${config.wikidexUrl} · contraste oficial ${config.officialUrl}`)
  const document = createRegulationCatalog(config.code, {
    eligibility: { name: `WikiDex · ${config.wikidexPage}`, url: config.wikidexUrl },
    speeds: { name: `WikiDex · fichas de Pokémon${baseline.length ? `; catálogo ${config.baselineCode} para entradas existentes` : ''}`, url: 'https://www.wikidex.net/' },
    artwork: { name: 'WikiDex CDN', url: 'https://www.wikidex.net/' },
    officialRegulation: { name: `Pokémon Champions · Regulation Set ${config.code}`, url: config.officialUrl },
  }, catalog)
  // Validate in report mode as well; a successful report must be safe to write.
  validateRegulationCatalog(document, config, previous, baseline)
  if (!process.argv.includes('--write')) {
    console.log('Modo informe: no se ha escrito ningún archivo. Añade --write tras revisar el resultado.')
    return
  }
  const temporaryDirectory = await mkdtemp(join(dirname(outputPath), '.catalog-'))
  try {
    const temporaryPath = join(temporaryDirectory, 'catalog.json')
    await writeFile(temporaryPath, `${JSON.stringify(document, null, 2)}\n`)
    await rename(temporaryPath, outputPath)
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true })
  }
  console.log(`Catálogo escrito en ${outputPath}.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error: unknown) => { console.error(error); process.exitCode = 1 })
}
