import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { PokemonCatalog } from '../src/data/types.ts'
import { getRegulationConfig } from './regulation-config.ts'
import { validateRegulationCatalog } from './regulation-validation.ts'

const args = process.argv.slice(2)
if (args.length > 1) throw new Error('Uso: npm run validate:data -- [ruta-del-catálogo.json]')
const catalog = JSON.parse(await readFile(resolve(args[0] ?? 'src/data/pokemon-mb.json'), 'utf8')) as PokemonCatalog
const config = getRegulationConfig(catalog.regulation)
const baseline = config.baselineCode
  ? JSON.parse(await readFile(resolve(`src/data/pokemon-${config.baselineCode.replace('-', '').toLowerCase()}.json`), 'utf8')) as PokemonCatalog
  : undefined
validateRegulationCatalog(catalog, config, [], baseline?.pokemon)

const gourgeistSpeeds: Record<string, number> = { gourgeist: 84, 'gourgeist-2': 99, 'gourgeist-3': 69, 'gourgeist-4': 54 }
for (const [id, expectedSpeed] of Object.entries(gourgeistSpeeds)) {
  const pokemon = catalog.pokemon.find((entry) => entry.id === id)
  if (pokemon?.baseStats.speed !== expectedSpeed) throw new Error(`Velocidad de ${id} incorrecta: se esperaba ${expectedSpeed}.`)
}
console.log(`Dataset válido (${catalog.regulation}): ${catalog.pokemon.length} entradas, ${catalog.pokemon.filter((entry) => entry.isMega).length} megaevoluciones.`)
