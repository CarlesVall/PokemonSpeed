import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as fs from 'node:fs/promises'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { entries, main, speed } from './generate-regulation-data'
import { getRegulationConfig } from './regulation-config'
import * as configuration from './regulation-config'
import { validateRegulationCatalog } from './regulation-validation'
import mb from '../src/data/pokemon-mb.json'
import type { PokemonCatalog, PokemonEntry } from '../src/data/types'

vi.mock('node:fs/promises', async (original) => ({
  ...await original<typeof import('node:fs/promises')>(),
  readFile: vi.fn(), mkdtemp: vi.fn(), writeFile: vi.fn(), rename: vi.fn(), rm: vi.fn(),
}))
const catalog = mb as PokemonCatalog
const fixture = readFileSync(new URL('./fixtures/forms.wikitext', import.meta.url), 'utf8')
const config = getRegulationConfig('M-B')
const argv = [...process.argv]
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); process.argv = [...argv] })

describe('WikiDex parsing', () => {
  it('reads the requested form without using the base stat', () => {
    expect(speed(fixture, 'Gourgeist forma pequeña')).toBe(99)
    expect(speed(fixture, 'Gourgeist forma grande')).toBe(69)
  })
  it('uses the current generation and labelled blocks without borrowing a mega speed', () => {
    const historical = '== Características de combate ==\n=== Raichu ===\n=== De la primera a la quinta generación ===\n| Velocidad = 100\n=== A partir de la sexta generación ===\n| Velocidad = 110\n=== Mega-Raichu ===\n| Velocidad = 130\n== Otros datos =='
    expect(speed(historical, 'Raichu')).toBe(110)
    expect(speed(historical, 'Mega-Raichu')).toBe(130)
    const labelled = '== Características de combate ==\nLas [[características]] de Pinsir son:\n{{Características\n| Velocidad = 85\n}}\nLas [[características]] de Mega-Pinsir son:\n{{Características\n| Velocidad = 105\n}}\n== Otros datos =='
    expect(speed(labelled, 'Pinsir')).toBe(85)
    expect(speed(labelled, 'Mega-Pinsir')).toBe(105)
  })
  it('rejects missing, empty, duplicate and unqualified ambiguous sections', () => {
    expect(() => speed(fixture, 'Forma desconocida')).toThrow('Sección')
    expect(() => speed(fixture, 'Forma sin velocidad')).toThrow('Velocidad')
    expect(() => speed(fixture + '\n=== Gourgeist forma pequeña ===\n|Velocidad = 1', 'Gourgeist forma pequeña')).toThrow('ambigua')
    expect(() => speed(fixture)).toThrow('ambigua')
  })
  it('parses repeated forms and exposes unrecognized templates as an empty result', () => {
    const source = '{{Pokémon tipo|Pokémon=Gourgeist|IMG=A.png}}\n{{Pokémon tipo|Pokémon=Gourgeist|IMG=B.png}}'
    expect(entries(source, false).map((entry) => entry.occurrence)).toEqual([1, 2])
    expect(entries('{{Otra plantilla|Pokémon=Gourgeist}}', false)).toEqual([])
  })
})

describe('catalog write safeguards', () => {
  it('accepts the existing validated M-B', () => expect(() => validateRegulationCatalog(catalog, config)).not.toThrow())
  it('rejects empty, partial and mega-incomplete catalogs', () => {
    for (const pokemon of [[], catalog.pokemon.slice(1), catalog.pokemon.map((entry) => ({ ...entry, isMega: false }))]) {
      expect(() => validateRegulationCatalog({ ...catalog, pokemon }, config)).toThrow('incompleto')
    }
  })
  it('rejects unexpected losses even when the minimum counts are satisfied', () => {
    const lost = { ...catalog.pokemon[0], id: 'lost' }
    expect(() => validateRegulationCatalog(catalog, config, [lost])).toThrow('Bajas inesperadas')
    expect(() => validateRegulationCatalog(catalog, { ...config, allowedRemovals: ['lost'] }, [lost])).not.toThrow()
  })
  const baseline = catalog.pokemon
  const newEntry = (id: string, dexNumber: number): PokemonEntry => ({ ...baseline[0], id, dexNumber, isMega: false })
  const mc = { ...catalog, regulation: 'M-C' as const }
  const mcConfig = getRegulationConfig('M-C')
  it('does not count 26 forms of one species as 26 new species', () => {
    const pokemon = [...baseline, ...Array.from({ length: 26 }, (_, index) => newEntry(`form-${index}`, 2000))]
    expect(() => validateRegulationCatalog({ ...mc, pokemon }, mcConfig, [], baseline)).toThrow('1 especies nuevas')
  })
  it('accepts 26 distinct new species and rejects baseline losses', () => {
    const additions = Array.from({ length: 27 }, (_, index) => newEntry(`new-${index}`, 2000 + index))
    expect(() => validateRegulationCatalog({ ...mc, pokemon: [...baseline, ...additions] }, mcConfig, [], baseline)).not.toThrow()
    expect(() => validateRegulationCatalog({ ...mc, pokemon: [...baseline.slice(1), ...additions] }, mcConfig, [], baseline)).toThrow('Bajas inesperadas')
  })
  it('validates stat ranges before writing', () => {
    const pokemon = catalog.pokemon.map((entry, index) => index ? entry : { ...entry, baseStats: { speed: 999 } })
    expect(() => validateRegulationCatalog({ ...catalog, pokemon }, config)).toThrow('Velocidad')
  })
  it('never writes when a changed WikiDex template yields no entries', async () => {
    process.argv = ['node', 'generator', '--code', 'M-B', '--write']
    vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify(catalog))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ query: { pages: [{ title: 'Reglamento M-B', revisions: [{ slots: { main: { content: '=== Pokémon permitidos ===\n{{Nueva plantilla}}\n=== Megaevoluciones permitidas ===\n{{Nueva plantilla}}\n== Torneos ==' } } }] }] } }) }))
    await expect(main()).rejects.toThrow('Catálogo incompleto')
    expect(fs.mkdtemp).not.toHaveBeenCalled()
    expect(fs.writeFile).not.toHaveBeenCalled()
    expect(fs.rename).not.toHaveBeenCalled()
  })
})


it.each([false, true])('validates a complete fixture before optional atomic writing (write=%s)', async (write) => {
  process.argv = ['node', 'generator', '--code', 'M-B', ...(write ? ['--write'] : [])]
  vi.spyOn(configuration, 'getRegulationConfig').mockReturnValue({ ...config, minimumEntries: 2, minimumMegas: 1 })
  vi.mocked(fs.readFile).mockResolvedValue(JSON.stringify({ pokemon: [] }))
  vi.mocked(fs.mkdtemp).mockResolvedValue('/tmp/catalog-test')
  vi.mocked(fs.writeFile).mockClear()
  vi.mocked(fs.rename).mockClear()
  vi.mocked(fs.mkdtemp).mockClear()
  const listing = '=== Pokémon permitidos ===\n{{Pokémon tipo|Pokémon=Pikachu|IMG=Pikachu.png}}\n=== Megaevoluciones permitidas ===\n{{Pokémon tipo|Pokémon=Mega Pikachu|IMG=Mega.png}}\n== Torneos =='
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const params = new URL(url).searchParams
    const titles = params.get('titles')!.split('|')
    const pages = titles.map((title) => params.get('prop') === 'imageinfo'
      ? { title, imageinfo: [{ url: `https://images.wikidexcdn.net/${title.slice(8)}` }] }
      : { title, revisions: [{ slots: { main: { content: title === 'Reglamento M-B' ? listing : '|númeronacional = 25\n|tipo1 = Eléctrico\n|Velocidad = 90' } } }] })
    return { ok: true, json: async () => ({ query: { pages } }) }
  }))
  await main()
  if (write) {
    expect(fs.writeFile).toHaveBeenCalledWith(join('/tmp/catalog-test', 'catalog.json'), expect.any(String))
    expect(fs.rename).toHaveBeenCalledWith(join('/tmp/catalog-test', 'catalog.json'), expect.stringContaining('pokemon-mb.json'))
    expect(fs.rm).toHaveBeenCalledWith('/tmp/catalog-test', { recursive: true, force: true })
  } else {
    expect(fs.mkdtemp).not.toHaveBeenCalled()
    expect(fs.writeFile).not.toHaveBeenCalled()
    expect(fs.rename).not.toHaveBeenCalled()
  }
})
