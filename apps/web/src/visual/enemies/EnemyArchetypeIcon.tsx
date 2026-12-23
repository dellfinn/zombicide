import type { EnemyArchetype } from "./types";

export interface EnemyArchetypeIconProps {
  readonly archetype: EnemyArchetype;
  readonly size?: number;
  readonly className?: string;
}

/**
 * Ícones vetoriais medievais customizados por arquétipo de inimigo
 * (crânio carmesim, garras âmbar, escudo bronze, chifres de abominação, sigilo arcano).
 */
export function EnemyArchetypeIcon({
  archetype,
  size = 15,
  className,
}: EnemyArchetypeIconProps) {
  switch (archetype) {
    case "walker":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M12 2.5C7.3 2.5 4 5.8 4 10.2c0 2.5 1.1 4.5 2.7 5.7v2.4c0 .9.7 1.7 1.6 1.7h7.4c.9 0 1.6-.8 1.6-1.7v-2.4c1.6-1.2 2.7-3.2 2.7-5.7C20 5.8 16.7 2.5 12 2.5Z"
            fill="#d63a35"
            stroke="#5c1311"
            strokeWidth="1.2"
          />
          <ellipse cx="9" cy="10.8" rx="1.9" ry="2.1" fill="#180c0b" />
          <ellipse cx="15" cy="10.8" rx="1.9" ry="2.1" fill="#180c0b" />
          <path d="M12 13.1l-1.1 2h2.2l-1.1-2Z" fill="#180c0b" />
          <path
            d="M9.5 17.3v2.3M12 17.3v2.3M14.5 17.3v2.3"
            stroke="#180c0b"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
      );

    case "runner":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M4.2 19.6C6.4 13.6 9.8 8.4 14.2 3.4c-.6 5.2-3.4 10.6-7.8 16.2H4.2Z"
            fill="#f59e0b"
          />
          <path
            d="M9.4 20.6c2.4-6 5.8-11.4 10.2-16.4-.8 5.4-3.6 11-8 16.4H9.4Z"
            fill="#f97316"
          />
          <path
            d="M14.8 20.2c1.8-4.2 4-8 6.8-11.6-.6 3.8-2.4 7.6-5.2 11.6h-1.6Z"
            fill="#fbbf24"
          />
        </svg>
      );

    case "fatty":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M12 2.4 4.4 5.3v6.2c0 5.1 3.2 8.8 7.6 10.4 4.4-1.6 7.6-5.3 7.6-10.4V5.3L12 2.4Z"
            fill="#9b946e"
            stroke="#3d3826"
            strokeWidth="1.3"
          />
          <path
            d="M12 3.8v16.7c3.4-1.4 6-4.4 6-8.8V6.2L12 3.8Z"
            fill="#6f6a4d"
            opacity="0.72"
          />
          <path
            d="M12 5.4 6.2 7.5v4c0 3.7 2.2 6.5 5.8 7.8"
            stroke="#d6cfa8"
            strokeWidth="1.1"
            strokeLinecap="round"
            opacity="0.75"
          />
        </svg>
      );

    case "abomination":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M5.2 3.2C3.8 5.4 3.8 8.3 5.7 10.4L7.2 9.1C6.2 7.7 6.1 5.8 6.9 4.2L5.2 3.2ZM18.8 3.2c1.4 2.2 1.4 5.1-.5 7.2l-1.5-1.3c1-1.4 1.1-3.3.3-4.9l1.7-1Z"
            fill="#e05347"
          />
          <path
            d="M12 5.4c-3.8 0-6.5 2.7-6.5 6.4 0 2.5 1.3 4.8 3.1 6l.9 2.6h5l.9-2.6c1.8-1.2 3.1-3.5 3.1-6 0-3.7-2.7-6.4-6.5-6.4Z"
            fill="#c9322c"
            stroke="#4d1110"
            strokeWidth="1.2"
          />
          <path d="M8.3 11.4l2.7 1.3-2.4 1.1-.3-2.4ZM15.7 11.4l-2.7 1.3 2.4 1.1.3-2.4Z" fill="#1b0909" />
          <path
            d="M9.6 16.5h4.8M10.4 16.5v1.9M13.6 16.5v1.9"
            stroke="#1b0909"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </svg>
      );

    case "necromancer":
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M12 2.4 5.2 11.8c-.7 1-.9 2.2-.6 3.4l1.4 5.2h12l1.4-5.2c.3-1.2.1-2.4-.6-3.4L12 2.4Z"
            fill="#9333ea"
            stroke="#3b0764"
            strokeWidth="1.2"
          />
          <path
            d="M12 6.8c-2.2 1.8-3.6 4.2-3.6 6.8 0 2.1 1.6 3.7 3.6 3.7s3.6-1.6 3.6-3.7c0-2.6-1.4-5-3.6-6.8Z"
            fill="#1f0d33"
          />
          <circle cx="10.4" cy="13.2" r="1.1" fill="#e879f9" />
          <circle cx="13.6" cy="13.2" r="1.1" fill="#e879f9" />
        </svg>
      );

    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M12 3 4 12l8 9 8-9-8-9Z"
            fill="#94a3b8"
            stroke="#334155"
            strokeWidth="1.2"
          />
        </svg>
      );
  }
}

export function SwordActionIcon({ size = 12 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M19.5 4.5 14 5.8 6.4 13.4l4.2 4.2 7.6-7.6 1.3-5.5Z"
        fill="#f6d186"
        stroke="#4a2c12"
        strokeWidth="1.2"
      />
      <path
        d="M5.2 12.2 11.8 18.8M7.6 16.4l-3.2 3.2"
        stroke="#f6d186"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ChargeActionIcon({ size = 12 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 12h12m0 0-4.5-4.5M17 12l-4.5 4.5"
        stroke="#ffe099"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
