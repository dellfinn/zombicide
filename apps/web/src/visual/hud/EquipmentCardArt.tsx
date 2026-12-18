import type { EquippedItemView } from './types'

interface EquipmentCardArtProps {
  readonly item: EquippedItemView
}

/**
 * Ilustrações vetoriais medievais com sombreamento metálico, relevo e iluminação direcional
 * no mesmo estilo visual pintado das cartas de Zombicide: Black Plague.
 */
export function EquipmentCardArt({ item }: EquipmentCardArtProps) {
  const id = item.definitionId.toLowerCase()

  if (id.includes('shield') || id === 'buckler') {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <defs>
          <radialGradient id="shieldWood" cx="38%" cy="32%" r="68%">
            <stop offset="0%" stopColor="#9c6b43" />
            <stop offset="55%" stopColor="#6b4426" />
            <stop offset="100%" stopColor="#351e10" />
          </radialGradient>
          <linearGradient id="shieldRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="45%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#1e293b" />
          </linearGradient>
          <radialGradient id="shieldBoss" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="40%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#1e293b" />
          </radialGradient>
        </defs>
        <ellipse cx="64" cy="66" rx="43" ry="43" fill="rgba(0,0,0,0.48)" />
        <circle cx="60" cy="60" r="44" fill="url(#shieldRim)" stroke="#17120e" strokeWidth="2.5" />
        <circle cx="60" cy="60" r="37" fill="url(#shieldWood)" stroke="#24150b" strokeWidth="1.5" />
        <line x1="40" y1="28" x2="40" y2="92" stroke="rgba(26,14,7,0.45)" strokeWidth="1.5" />
        <line x1="60" y1="23" x2="60" y2="97" stroke="rgba(26,14,7,0.45)" strokeWidth="1.5" />
        <line x1="80" y1="28" x2="80" y2="92" stroke="rgba(26,14,7,0.45)" strokeWidth="1.5" />
        <circle cx="60" cy="60" r="14" fill="url(#shieldBoss)" stroke="#1e293b" strokeWidth="2" />
        <circle cx="60" cy="60" r="5" fill="#334155" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
          const rad = (deg * Math.PI) / 180
          return (
            <circle
              key={deg}
              cx={60 + Math.cos(rad) * 40.5}
              cy={60 + Math.sin(rad) * 40.5}
              r="2.1"
              fill="#e2e8f0"
              stroke="#0f172a"
              strokeWidth="0.8"
            />
          )
        })}
      </svg>
    )
  }

  if (id.includes('chainmail') || item.category === 'armor') {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mailMetal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="48%" stopColor="#7c8794" />
            <stop offset="100%" stopColor="#27303a" />
          </linearGradient>
          <linearGradient id="leatherTrim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#85522d" />
            <stop offset="100%" stopColor="#3b2110" />
          </linearGradient>
        </defs>
        <path
          d="M36 24 L50 18 Q60 26 70 18 L84 24 L102 44 L90 58 L82 52 L84 102 Q60 108 36 102 L38 52 L30 58 L18 44 Z"
          fill="rgba(0,0,0,0.45)"
          transform="translate(3,4)"
        />
        <path
          d="M36 24 L50 18 Q60 26 70 18 L84 24 L102 44 L90 58 L82 52 L84 102 Q60 108 36 102 L38 52 L30 58 L18 44 Z"
          fill="url(#mailMetal)"
          stroke="#1a1816"
          strokeWidth="2.5"
        />
        <rect x="37" y="66" width="46" height="8" rx="2" fill="url(#leatherTrim)" stroke="#1f1208" strokeWidth="1.4" />
        <rect x="55" y="64" width="10" height="12" rx="1.5" fill="#d4a74a" stroke="#362208" strokeWidth="1.2" />
        <path d="M24 38 Q36 24 48 28 L44 44 Q32 48 24 38 Z" fill="url(#leatherTrim)" stroke="#1a120a" strokeWidth="1.6" />
        <path d="M96 38 Q84 24 72 28 L76 44 Q88 48 96 38 Z" fill="url(#leatherTrim)" stroke="#1a120a" strokeWidth="1.6" />
      </svg>
    )
  }

  if (id.includes('axe')) {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <defs>
          <linearGradient id="axeBlade" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="50%" stopColor="#94a3b8" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <linearGradient id="axeHaft" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8c5a32" />
            <stop offset="100%" stopColor="#3e2310" />
          </linearGradient>
        </defs>
        <g transform="rotate(-38 60 60)">
          <rect x="55" y="16" width="10" height="92" rx="3" fill="url(#axeHaft)" stroke="#1b1109" strokeWidth="2" />
          <path
            d="M62 24 C86 18 98 34 94 56 C82 54 72 52 62 46 Z"
            fill="url(#axeBlade)"
            stroke="#1e293b"
            strokeWidth="2.2"
          />
          <path
            d="M58 26 C38 22 30 34 34 50 C44 48 50 46 58 44 Z"
            fill="url(#axeBlade)"
            stroke="#1e293b"
            strokeWidth="2.2"
          />
          <rect x="53" y="28" width="14" height="16" rx="2" fill="#475569" stroke="#0f172a" strokeWidth="1.5" />
        </g>
      </svg>
    )
  }

  if (id.includes('bow') || id.includes('crossbow')) {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <defs>
          <linearGradient id="bowWood" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#b07a49" />
            <stop offset="100%" stopColor="#452711" />
          </linearGradient>
        </defs>
        <path
          d="M34 18 C78 24 88 50 86 60 C88 70 78 96 34 102"
          fill="none"
          stroke="url(#bowWood)"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <line x1="34" y1="19" x2="34" y2="101" stroke="#e2d6bc" strokeWidth="1.6" />
        <line x1="22" y1="60" x2="98" y2="60" stroke="#cbd5e1" strokeWidth="3" />
        <polygon points="103,60 91,53 93,60 91,67" fill="#f1f5f9" stroke="#1e293b" strokeWidth="1.2" />
        <polygon points="20,60 29,55 27,60 29,65" fill="#b91c1c" />
      </svg>
    )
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

  if (id.includes('torch') || id.includes('lantern')) {
    return (
      <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
        <g transform="rotate(24 60 64)">
          <rect x="54" y="48" width="12" height="58" rx="3" fill="#6b4226" stroke="#1e1209" strokeWidth="2" />
          <rect x="50" y="42" width="20" height="10" rx="2" fill="#475569" stroke="#0f172a" strokeWidth="1.6" />
          <path d="M60 12 C74 24 76 38 60 44 C44 38 46 24 60 12 Z" fill="#f97316" stroke="#7c2d12" strokeWidth="1.5" />
          <path d="M60 22 C67 29 68 37 60 41 C52 37 53 29 60 22 Z" fill="#fef08a" />
        </g>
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

  // Espada Curta / Adaga (padrão medieval com lâmina metálica chanfrada)
  const isDagger = id.includes('dagger')
  return (
    <svg viewBox="0 0 120 120" className="bp-item-svg" aria-hidden="true">
      <defs>
        <linearGradient id="bladeLight" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="50%" stopColor="#cbd5e1" />
          <stop offset="51%" stopColor="#64748b" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id="hiltGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f3d082" />
          <stop offset="100%" stopColor="#7c5620" />
        </linearGradient>
      </defs>
      <g transform="rotate(42 60 60)">
        <polygon
          points={isDagger ? '60,22 67,44 65,72 55,72 53,44' : '60,10 68,26 66,76 54,76 52,26'}
          fill="rgba(0,0,0,0.45)"
          transform="translate(4,4)"
        />
        <polygon
          points={isDagger ? '60,22 67,44 65,72 55,72 53,44' : '60,10 68,26 66,76 54,76 52,26'}
          fill="url(#bladeLight)"
          stroke="#171717"
          strokeWidth="2"
        />
        <line x1="60" y1={isDagger ? 26 : 16} x2="60" y2="74" stroke="rgba(255,255,255,0.55)" strokeWidth="1.2" />
        <rect x="42" y="74" width="36" height="7" rx="3" fill="url(#hiltGold)" stroke="#23160a" strokeWidth="1.8" />
        <rect x="55.5" y="81" width="9" height="19" rx="2" fill="#5b341a" stroke="#1b0f07" strokeWidth="1.8" />
        <circle cx="60" cy="103" r="6" fill="url(#hiltGold)" stroke="#23160a" strokeWidth="1.8" />
      </g>
    </svg>
  )
}
