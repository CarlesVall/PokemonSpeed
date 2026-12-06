// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { PokedexTable } from './PokedexTable'
import { ComparisonGame } from './ComparisonGame'
import { PokemonCard } from './PokemonCard'
import { SimulationView } from './SimulationView'
import md from '../data/pokemon-md.json'
import { useGame } from '../hooks/useGame'
import type { PokemonCatalog, PokemonEntry } from '../data/types'

const catalog: PokemonEntry[] = [
  { id: 'slow', dexNumber: 1, displayName: 'Lento', form: null, baseStats: { speed: 40 }, types: ['Agua'], isMega: false, assets: { wikidexPageUrl: 'https://www.wikidex.net/wiki/Test', imageUrl: 'https://images.wikidexcdn.net/test.png', imageAlt: '' } },
  { id: 'fast', dexNumber: 2, displayName: 'Rápido', form: null, baseStats: { speed: 100 }, types: ['Fuego'], isMega: false, assets: { wikidexPageUrl: 'https://www.wikidex.net/wiki/Test', imageUrl: 'https://images.wikidexcdn.net/test.png', imageAlt: '' } },
]
let container: HTMLDivElement
let root: Root
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})
afterEach(() => { act(() => root.unmount()); container.remove() })
const click = (selector: string) => act(() => container.querySelector<HTMLButtonElement>(selector)!.click())
const change = (selector: string, value: string) => act(() => {
  const input = container.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!
  const prototype = input.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(input, value)
  input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
})
const rows = () => [...container.querySelectorAll('tbody tr')].map((row) => row.textContent)

it('stages search, type and speed together, then clears draft and applied filters', () => {
  act(() => root.render(<PokedexTable catalog={catalog} regulation="M-D" />))
  change('[aria-label="Buscar en la tabla"]', 'rápido')
  click('.type-filter-trigger')
  const fire = [...container.querySelectorAll<HTMLButtonElement>('.type-filter-option')].find((button) => button.textContent === 'Fuego')!
  act(() => fire.click())
  change('[aria-label="Modo de filtro de velocidad"]', 'greater')
  change('[aria-label="Valor de velocidad"]', '90')
  expect(rows()).toHaveLength(2)
  click('.apply-filters')
  expect(rows()).toHaveLength(1)
  expect(rows()[0]).toContain('Rápido')
  click('.filters-toggle')
  expect(container.querySelector<HTMLElement>('#dex-filters')!.hidden).toBe(true)
  expect(rows()).toHaveLength(1)
  click('.filters-toggle')
  click('.clear-filters')
  expect(rows()).toHaveLength(2)
  expect(container.querySelector<HTMLInputElement>('[aria-label="Buscar en la tabla"]')!.value).toBe('')
  click('.apply-filters')
  expect(rows()).toHaveLength(2)
  click('.order-toggle')
  expect(rows()[0]).toContain('Lento')
})

it('treats a blank upper speed bound as unbounded', () => {
  act(() => root.render(<PokedexTable catalog={catalog} regulation="M-D" />))
  change('[aria-label="Modo de filtro de velocidad"]', 'between')
  change('[aria-label="Velocidad desde"]', '80')
  change('[aria-label="Velocidad hasta"]', '')
  click('.apply-filters')
  expect(rows()).toHaveLength(1)
  expect(rows()[0]).toContain('Rápido')
})

it('separates regular forms, ability variants and megas in the table and cards', () => {
  const forms: PokemonEntry[] = [
    catalog[0],
    { ...catalog[1], id: 'alternate', form: 'Forma Curvada' },
    { ...catalog[1], id: 'ability', displayName: 'Rápido (Fuerte Afecto)', form: 'Fuerte Afecto' },
    { ...catalog[1], id: 'mega', displayName: 'Mega-Rápido', form: 'Mega', isMega: true },
  ]
  act(() => root.render(<PokedexTable catalog={forms} regulation="M-D" />))
  expect(container.textContent).toContain('Reglamento M-D')
  change('[aria-label="Filtrar por forma"]', 'forms')
  click('.apply-filters')
  expect(rows()).toHaveLength(2)
  expect(rows().join(' ')).toContain('HABILIDAD')
  change('[aria-label="Filtrar por forma"]', 'mega')
  click('.apply-filters')
  expect(rows()).toHaveLength(1)
  expect(rows()[0]).toContain('MEGA')
  act(() => root.render(<PokemonCard pokemon={forms[1]} role="reference" revealed result={null} />))
  expect(container.querySelector('.pokemon-card .form-chip')?.textContent).toContain('FORMA · Curvada')
})

it('offers every Tatsugiri form and mega in the simulation switch', () => {
  const tatsugiri = (md as PokemonCatalog).pokemon.filter((pokemon) => pokemon.dexNumber === 978)
  act(() => root.render(<SimulationView catalog={tatsugiri} />))
  click('.sim-team--player .sim-team-slot')
  change('.sim-team--player .sim-picker input', 'Tatsugiri')
  const regular = [...container.querySelectorAll<HTMLButtonElement>('.sim-team--player .sim-picker-results button')]
    .find((button) => button.textContent?.includes('Tatsugiri (Forma Curvada)') && !button.textContent?.includes('MEGA'))!
  act(() => regular.click())
  const switchButtons = [...container.querySelectorAll<HTMLButtonElement>('.sim-team--player .sim-form-switch button')]
  expect(switchButtons).toHaveLength(6)
  const mega = switchButtons.find((button) => button.textContent?.includes('MEGA · FORMA CURVADA'))!
  act(() => mega.click())
  expect(container.querySelector('.sim-team--player .sim-team-slot')?.textContent).toContain('Mega-Tatsugiri (Forma Curvada)')
})

it('keeps choose and lock actions working inside the reference card', () => {
  function Game() { const game = useGame(catalog); return <ComparisonGame catalog={catalog} game={game} /> }
  act(() => root.render(<Game />))
  expect(container.querySelector('.reference-wrap .pokemon-card .change-button')).not.toBeNull()
  click('.change-button')
  expect(container.querySelector('.change-button')!.getAttribute('aria-expanded')).toBe('true')
  const option = [...container.querySelectorAll<HTMLButtonElement>('[role="option"]')].find((button) => button.textContent === 'Rápido')!
  act(() => option.click())
  expect(container.querySelector('#reference-selector')).toBeNull()
  expect(container.querySelector('.reference-wrap .pokemon-card')!.getAttribute('aria-label')).toContain('Rápido')
  expect(container.querySelector('.lock-button')!.getAttribute('aria-pressed')).toBe('true')
  click('.lock-button')
  expect(container.querySelector('.lock-button')!.getAttribute('aria-pressed')).toBe('false')
})
