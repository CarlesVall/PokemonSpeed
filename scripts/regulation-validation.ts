import type { PokemonCatalog, PokemonEntry } from '../src/data/types.ts'
import { validateCatalog } from '../src/domain/game.ts'
import type { RegulationConfig } from './regulation-config.ts'

export function validateRegulationCatalog(
  document: PokemonCatalog,
  config: RegulationConfig,
  previous: PokemonEntry[] = [],
  baseline: PokemonEntry[] = [],
) {
  validateCatalog(document)
  if (document.regulation !== config.code) throw new Error('El reglamento no coincide con la configuración.')
  const entries = document.pokemon
  const megas = entries.filter((entry) => entry.isMega).length
  if (entries.length < config.minimumEntries || megas < config.minimumMegas) {
    throw new Error(`Catálogo incompleto: mínimo ${config.minimumEntries} entradas y ${config.minimumMegas} megas; recibidas ${entries.length} y ${megas}.`)
  }
  const ids = new Set(entries.map((entry) => entry.id))
  const allowed = new Set(config.allowedRemovals ?? [])
  const removed = [...new Set([...previous, ...baseline].filter((entry) => !ids.has(entry.id) && !allowed.has(entry.id)).map((entry) => entry.id))]
  if (removed.length) throw new Error(`Bajas inesperadas: ${removed.join(', ')}. Revisa la fuente y declara solo las bajas confirmadas en allowedRemovals.`)
  if (config.baselineCode) {
    if (!baseline.length) throw new Error(`Falta el catálogo base ${config.baselineCode}.`)
    const existingSpecies = new Set(baseline.filter((entry) => !entry.isMega).map((entry) => entry.dexNumber))
    const newSpecies = new Set(entries.filter((entry) => !entry.isMega && !existingSpecies.has(entry.dexNumber)).map((entry) => entry.dexNumber))
    if (newSpecies.size < (config.minimumNewSpecies ?? 0)) {
      throw new Error(`Catálogo incompleto: ${newSpecies.size} especies nuevas; se esperan al menos ${config.minimumNewSpecies}. Las formas no cuentan como especies distintas.`)
    }
  }
}
