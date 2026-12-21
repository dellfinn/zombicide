import styles from "../uiKit.module.css";
import { clampDieValue, getDiePipPositions } from "./helpers";
import type { Die3DVariant } from "./types";

export interface Die3DProps {
  readonly value: number;
  readonly variant: Die3DVariant;
  readonly size?: number;
}

export function Die3D({ value, variant, size = 64 }: Die3DProps) {
  const clamped = clampDieValue(value);
  const pips = getDiePipPositions(clamped);

  if (variant === "blocked" || variant === "wound") {
    const isBlocked = variant === "blocked";
    const uid = `armor-die-${variant}-${clamped}`;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 88 88"
        className={isBlocked ? styles.die3dBlockedSvg : styles.die3dWoundSvg}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isBlocked ? "#9bd0f5" : "#9c3a2d"} />
            <stop offset="100%" stopColor={isBlocked ? "#3a6289" : "#4a1814"} />
          </linearGradient>
          <linearGradient id={`${uid}-left`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={isBlocked ? "#43698e" : "#4f1e1a"} />
            <stop offset="100%" stopColor={isBlocked ? "#1b2b3d" : "#1f0b0a"} />
          </linearGradient>
          <linearGradient id={`${uid}-right`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={isBlocked ? "#2d4966" : "#381311"} />
            <stop offset="100%" stopColor={isBlocked ? "#111c28" : "#140606"} />
          </linearGradient>
        </defs>
        {/* Sombra de contato */}
        <ellipse cx="44" cy="78" rx="28" ry="6" fill="rgba(0,0,0,0.65)" />
        {/* Face superior isométrica */}
        <path
          d="M44 8 L76 23 L44 39 L12 23 Z"
          fill={`url(#${uid}-top)`}
          stroke={isBlocked ? "#bae6fd" : "#f87171"}
          strokeOpacity="0.6"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        {/* Face esquerda */}
        <path
          d="M12 23 L44 39 L44 74 L12 58 Z"
          fill={`url(#${uid}-left)`}
          stroke={isBlocked ? "#7dd3fc" : "#dc2626"}
          strokeOpacity="0.45"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Face direita */}
        <path
          d="M76 23 L44 39 L44 74 L76 58 Z"
          fill={`url(#${uid}-right)`}
          stroke={isBlocked ? "#60a5fa" : "#b91c1c"}
          strokeOpacity="0.45"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        {/* Detalhe face esquerda: número gravado */}
        <text
          x="28"
          y="56"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="800"
          fontSize="24"
          fill={isBlocked ? "#e0f2fe" : "#fecaca"}
          style={{ filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.85))" }}
        >
          {value}
        </text>
        {/* Detalhe face direita: escudo (bloqueado) ou marcas de garra (ferimento) */}
        {isBlocked ? (
          <path
            d="M60 44 L69 47 V54 C69 60 64.5 64 60 66 C55.5 64 51 60 51 54 V47 Z"
            fill="#60a5fa"
            fillOpacity="0.35"
            stroke="#bae6fd"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        ) : (
          <g stroke="#ef4444" strokeWidth="2.1" strokeLinecap="round" opacity="0.9">
            <path d="M53 45 L67 62" />
            <path d="M58 43 L70 57" />
            <path d="M50 51 L62 65" />
          </g>
        )}
        {/* Número sutil no topo */}
        <text
          x="44"
          y="27"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="700"
          fontSize="13"
          fill={isBlocked ? "#e0f2fe" : "#fca5a5"}
          opacity="0.72"
        >
          {value}
        </text>
      </svg>
    );
  }

  const isHit = variant === "hit";
  const uid = `combat-die-${variant}-${clamped}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 88 88"
      className={isHit ? styles.die3dHitSvg : styles.die3dMissSvg}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-top`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHit ? "#fff9db" : "#73685c"} />
          <stop offset="55%" stopColor={isHit ? "#f3d082" : "#524940"} />
          <stop offset="100%" stopColor={isHit ? "#c99234" : "#3a332c"} />
        </linearGradient>
        <linearGradient id={`${uid}-left`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isHit ? "#e4b85e" : "#4a423a"} />
          <stop offset="100%" stopColor={isHit ? "#9c6a1f" : "#26211c"} />
        </linearGradient>
        <linearGradient id={`${uid}-right`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={isHit ? "#b98229" : "#36302a"} />
          <stop offset="100%" stopColor={isHit ? "#6a430f" : "#191512"} />
        </linearGradient>
      </defs>
      {/* Sombra de contato */}
      <ellipse cx="44" cy="79" rx="28" ry="6" fill="rgba(0,0,0,0.68)" />
      {/* Cubo 3D isométrico chanfrado */}
      <path
        d="M44 8 L76 23 L44 38 L12 23 Z"
        fill={`url(#${uid}-top)`}
        stroke={isHit ? "#fff5cc" : "#85786a"}
        strokeOpacity={isHit ? "0.88" : "0.45"}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 23 L44 38 L44 74 L12 58 Z"
        fill={`url(#${uid}-left)`}
        stroke={isHit ? "#f5d080" : "#5e544a"}
        strokeOpacity={isHit ? "0.65" : "0.4"}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path
        d="M76 23 L44 38 L44 74 L76 58 Z"
        fill={`url(#${uid}-right)`}
        stroke={isHit ? "#d49d3b" : "#473f37"}
        strokeOpacity={isHit ? "0.6" : "0.4"}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Pips na face superior (projetados em perspectiva isométrica) */}
      {pips.map(([px, py]) => {
        const nx = (px - 50) / 36;
        const ny = (py - 50) / 36;
        const isoX = 44 + (nx - ny) * 14;
        const isoY = 23 + (nx + ny) * 7;
        return (
          <ellipse
            key={`${px}-${py}`}
            cx={isoX}
            cy={isoY}
            rx={3.2}
            ry={1.9}
            fill={isHit ? "#4b2d07" : "#171411"}
            stroke={isHit ? "#fff1bd" : "#6c6054"}
            strokeWidth="0.45"
            strokeOpacity="0.55"
          />
        );
      })}
      {/* Pips decorativos nas faces laterais */}
      <circle cx="23" cy="43" r="2.6" fill={isHit ? "#3f2405" : "#14110f"} opacity="0.82" />
      <circle cx="33" cy="56" r="2.6" fill={isHit ? "#3f2405" : "#14110f"} opacity="0.82" />
      <circle cx="56" cy="48" r="2.5" fill={isHit ? "#381f04" : "#110f0d"} opacity="0.78" />
      <circle cx="65" cy="43" r="2.5" fill={isHit ? "#381f04" : "#110f0d"} opacity="0.78" />
      <circle cx="60" cy="59" r="2.5" fill={isHit ? "#381f04" : "#110f0d"} opacity="0.78" />
      {/* Badge numérico discreto no canto inferior do dado para leitura instantânea */}
      <g transform="translate(64, 64)">
        <circle
          cx="0"
          cy="0"
          r="11"
          fill={isHit ? "#231606" : "#161310"}
          stroke={isHit ? "#fde68a" : "#786c5e"}
          strokeWidth="1.4"
        />
        <text
          x="0"
          y="4.2"
          textAnchor="middle"
          fontFamily="Georgia, serif"
          fontWeight="800"
          fontSize="12"
          fill={isHit ? "#fff3c4" : "#b8ab9a"}
        >
          {value}
        </text>
      </g>
    </svg>
  );
}
