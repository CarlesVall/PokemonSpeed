import { expect, it } from 'vitest'
import catalog from './pokemon-md.json'
import baseline from './pokemon-mb.json'

it('keeps M-B entries and separates M-D species, forms and megas', () => {
  const entries = new Map(catalog.pokemon.map((pokemon) => [pokemon.id, pokemon]))
  expect(catalog.regulation).toBe('M-D')
  expect(catalog.pokemon).toHaveLength(349)
  expect(catalog.pokemon.filter((pokemon) => pokemon.isMega)).toHaveLength(84)
  for (const pokemon of baseline.pokemon) expect(entries.has(pokemon.id)).toBe(true)
  expect(entries.get('greninja-2')).toMatchObject({ displayName: 'Greninja (Fuerte Afecto)', isMega: false, baseStats: { speed: 122 } })
  for (const form of ['Forma Curvada', 'Forma Lánguida', 'Forma Recta']) {
    expect(catalog.pokemon.filter((pokemon) => pokemon.dexNumber === 978 && pokemon.form === form)).toHaveLength(2)
  }
  expect(entries.get('mega-heatran')).toMatchObject({ isMega: true, baseStats: { speed: 67 } })
  expect(entries.get('regieleki')?.baseStats.speed).toBe(200)
})
