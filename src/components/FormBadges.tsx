import type { PokemonEntry } from '../data/types'

export const isAlternateForm = (pokemon: PokemonEntry) => !pokemon.isMega && Boolean(pokemon.form && pokemon.form !== 'Mega')

export function FormBadges({ pokemon, compact = false }: { pokemon: PokemonEntry; compact?: boolean }) {
  const form = pokemon.form && pokemon.form !== 'Mega' ? pokemon.form : null
  const formLabel = form?.replace(/^(?:Forma|Variante)\s+/i, '')
  if (!pokemon.isMega && !form) return null

  return <span className={'form-badges' + (compact ? ' form-badges--compact' : '')}>
    {pokemon.isMega && <span className="mega-chip">MEGA</span>}
    {form && <span className={'form-chip' + (form === 'Fuerte Afecto' ? ' form-chip--ability' : '')}>
      {form === 'Fuerte Afecto' ? 'HABILIDAD' : 'FORMA'} · {formLabel}
    </span>}
  </span>
}
