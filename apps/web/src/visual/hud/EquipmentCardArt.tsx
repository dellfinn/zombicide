import battleAxeImg from '../ui/assets/bottom/equip-battle-axe.webp'
import chainmailImg from '../ui/assets/bottom/equip-chainmail.webp'
import crossbowImg from '../ui/assets/bottom/equip-crossbow.webp'
import longbowImg from '../ui/assets/bottom/equip-longbow.webp'
import shieldImg from '../ui/assets/bottom/equip-shield.webp'
import shortSwordImg from '../ui/assets/bottom/equip-short-sword.webp'
import torchImg from '../ui/assets/bottom/equip-torch.webp'
import type { EquippedItemView } from './types'

interface EquipmentCardArtProps {
  readonly item: EquippedItemView
}

const IMG_STYLE = {
  width: '100%',
  height: '100%',
  objectFit: 'contain' as const,
  display: 'block',
  filter: 'drop-shadow(0 4px 6px rgba(0, 0, 0, 0.78))',
  pointerEvents: 'none' as const,
  userSelect: 'none' as const,
}

/**
 * Ilustrações pintadas de alta definição (com fallback vetorial para feitiços/elixires)
 * no estilo visual dark medieval de Zombicide: Black Plague / Baldur's Gate 3.
 */
export function EquipmentCardArt({ item }: EquipmentCardArtProps) {
  const id = item.definitionId.toLowerCase()
  const name = item.name.toLowerCase()

  if (id.includes('shield') || id === 'buckler' || name.includes('escudo')) {
    return <img src={shieldImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
  }

  if (id.includes('chainmail') || item.category === 'armor' || name.includes('malha') || name.includes('armadura')) {
    return <img src={chainmailImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
  }

  if (id.includes('axe') || name.includes('machado')) {
    return <img src={battleAxeImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
  }

  if (id.includes('crossbow') || name.includes('besta')) {
    return <img src={crossbowImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
  }

  if (id.includes('bow') || name.includes('arco')) {
    return <img src={longbowImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
  }

  if (id.includes('torch') || id.includes('lantern') || name.includes('tocha') || name.includes('lanterna')) {
    return <img src={torchImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
  }

  if (id.includes('fire') || id.includes('mana') || item.category === 'spell') {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <defs>
          <radialGradient id="fireCore" cx="50%" cy="55%" r="55%">
            <stop offset="0%" stopColor="#fef9c3" />
            <stop offset="38%" stopColor="#facc15" />
            <stop offset="72%" stopColor="#ea580c" />
            <stop offset="100%" stopColor="#7f1d1d" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="60" cy="64" r="44" fill="url(#fireCore)" />
        <path
          d="M60 18 C74 36 88 48 84 70 C81 86 70 96 60 96 C46 96 36 85 36 69 C36 52 50 40 60 18 Z"
          fill="#f97316"
          stroke="#450a0a"
          strokeWidth="2"
        />
        <path
          d="M60 38 C69 50 74 60 71 74 C69 83 65 88 60 88 C53 88 48 81 48 72 C48 60 54 50 60 38 Z"
          fill="#fef08a"
        />
      </svg>
    )
  }

  if (id.includes('elixir') || item.category === 'consumable') {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <defs>
          <radialGradient id="elixirFill" cx="40%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#86efac" />
            <stop offset="55%" stopColor="#16a34a" />
            <stop offset="100%" stopColor="#14532d" />
          </radialGradient>
        </defs>
        <rect x="52" y="20" width="16" height="10" rx="2" fill="#92400e" stroke="#291507" strokeWidth="1.8" />
        <rect x="49" y="28" width="22" height="12" rx="2" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.8" />
        <circle cx="60" cy="70" r="30" fill="url(#elixirFill)" stroke="#1e293b" strokeWidth="2.4" />
        <ellipse cx="49" cy="59" rx="7" ry="11" fill="rgba(255,255,255,0.34)" transform="rotate(-24 49 59)" />
      </svg>
    )
  }

  // Espada Curta / Adaga / Arma corpo-a-corpo padrão
  return <img src={shortSwordImg} alt="" aria-hidden="true" style={IMG_STYLE} draggable={false} />
}
