import idAnn from '../../../../../references/characters/id-ann.webp'
import idBaldric from '../../../../../references/characters/id-baldric.webp'
import idClovis from '../../../../../references/characters/id-clovis.webp'
import idNelly from '../../../../../references/characters/id-nelly.webp'
import idSamson from '../../../../../references/characters/id-samson.webp'
import idSilas from '../../../../../references/characters/id-silas.webp'
import portraitAnn from '../../../../../references/characters/portrait-ann.webp'
import portraitBaldric from '../../../../../references/characters/portrait-baldric.webp'
import portraitClovis from '../../../../../references/characters/portrait-clovis.webp'
import portraitNelly from '../../../../../references/characters/portrait-nelly.webp'
import portraitSamson from '../../../../../references/characters/portrait-samson.webp'
import portraitSilas from '../../../../../references/characters/portrait-silas.webp'
import type { EquippedItemView } from './types'

export interface SurvivorCardAsset {
  readonly id: string
  readonly displayName: string
  readonly idCardUrl: string
  readonly portraitUrl: string
  readonly pegColor: string
  readonly pegGlow: string
  readonly bodySpecialization: string
}

export const SURVIVOR_CARD_ASSETS: Readonly<Record<string, SurvivorCardAsset>> = {
  clovis: {
    id: 'clovis',
    displayName: 'Clovis',
    idCardUrl: idClovis,
    portraitUrl: portraitClovis,
    pegColor: '#2563eb',
    pegGlow: 'rgba(59, 130, 246, 0.55)',
    bodySpecialization: 'Escudo',
  },
  nelly: {
    id: 'nelly',
    displayName: 'Nelly',
    idCardUrl: idNelly,
    portraitUrl: portraitNelly,
    pegColor: '#d97706',
    pegGlow: 'rgba(245, 158, 11, 0.55)',
    bodySpecialization: 'Adaga',
  },
  baldric: {
    id: 'baldric',
    displayName: 'Baldric',
    idCardUrl: idBaldric,
    portraitUrl: portraitBaldric,
    pegColor: '#7c3aed',
    pegGlow: 'rgba(139, 92, 246, 0.55)',
    bodySpecialization: 'Espada',
  },
  ann: {
    id: 'ann',
    displayName: 'Ann',
    idCardUrl: idAnn,
    portraitUrl: portraitAnn,
    pegColor: '#dc2626',
    pegGlow: 'rgba(239, 68, 68, 0.55)',
    bodySpecialization: 'Adaga',
  },
  samson: {
    id: 'samson',
    displayName: 'Samson',
    idCardUrl: idSamson,
    portraitUrl: portraitSamson,
    pegColor: '#16a34a',
    pegGlow: 'rgba(34, 197, 94, 0.55)',
    bodySpecialization: 'Escudo',
  },
  silas: {
    id: 'silas',
    displayName: 'Silas',
    idCardUrl: idSilas,
    portraitUrl: portraitSilas,
    pegColor: '#0891b2',
    pegGlow: 'rgba(6, 182, 212, 0.55)',
    bodySpecialization: 'Espada',
  },
}

const FALLBACK_COLORS = ['#2563eb', '#d97706', '#7c3aed', '#dc2626', '#16a34a', '#0891b2'] as const

export function getSurvivorCardAsset(
  characterId: string,
  index = 0,
): SurvivorCardAsset | null {
  const exact = SURVIVOR_CARD_ASSETS[characterId.toLowerCase()]
  if (exact) return exact
  const keys = Object.keys(SURVIVOR_CARD_ASSETS)
  const fallbackKey = keys[index % keys.length]
  const fallback = SURVIVOR_CARD_ASSETS[fallbackKey]
  if (!fallback) return null
  return {
    ...fallback,
    pegColor: FALLBACK_COLORS[index % FALLBACK_COLORS.length],
  }
}

export interface EquipmentCardStats {
  readonly range: string
  readonly dice: string
  readonly accuracy: string
  readonly damage: string
  readonly armorText: string | null
  readonly categoryLabel: string
  readonly noisy: boolean
}

const KNOWN_ITEM_STATS: Readonly<Record<string, Partial<EquipmentCardStats>>> = {
  'short-sword': { range: '0', dice: '1', accuracy: '4+', damage: '1', noisy: false },
  'battle-axe': { range: '0', dice: '2', accuracy: '4+', damage: '2', noisy: true },
  dagger: { range: '0', dice: '1', accuracy: '4+', damage: '1', noisy: false },
  longbow: { range: '1-2', dice: '2', accuracy: '3+', damage: '1', noisy: false },
  crossbow: { range: '1-2', dice: '1', accuracy: '4+', damage: '2', noisy: false },
  'fire-bolt': { range: '1-2', dice: '2', accuracy: '4+', damage: '1', noisy: true },
  buckler: { armorText: 'ARMADURA 4+', noisy: false },
  chainmail: { armorText: 'ARMADURA 4+', noisy: false },
  torch: { armorText: 'ILUMINA ZONA', noisy: false },
  lantern: { armorText: 'ILUMINA ZONA', noisy: false },
  elixir: { armorText: 'CURA +1 VIDA', noisy: false },
}

export function getEquipmentCardStats(item: EquippedItemView): EquipmentCardStats {
  const known = KNOWN_ITEM_STATS[item.definitionId] ?? {}
  const categoryLabels: Record<string, string> = {
    weapon: 'Arma',
    armor: 'Armadura',
    spell: 'Magia',
    utility: 'Utilitário',
    consumable: 'Consumível',
  }
  return {
    range: known.range ?? (item.category === 'weapon' || item.category === 'spell' ? '0' : '—'),
    dice: known.dice ?? (item.category === 'weapon' || item.category === 'spell' ? '1' : '—'),
    accuracy: known.accuracy ?? (item.category === 'weapon' || item.category === 'spell' ? '4+' : '—'),
    damage: known.damage ?? (item.category === 'weapon' || item.category === 'spell' ? '1' : '—'),
    armorText: known.armorText ?? null,
    categoryLabel: categoryLabels[item.category] ?? item.category,
    noisy: known.noisy ?? false,
  }
}
