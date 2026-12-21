import { DoorOpen, Search, Swords, Volume2 } from "../../icons";
import type { TacticalActionId } from "./helpers";

export function WingedBootIcon() {
  return (
    <svg viewBox="0 0 32 32" width={26} height={26} fill="none" aria-hidden="true">
      <path
        d="M11 6.5 L18.5 8 L17.5 16.5 L25.5 19.5 C26.8 20 27.5 21.2 27.2 22.6 L26.5 25 L8.2 25 L9.8 14.5 L11 6.5 Z"
        fill="currentColor"
      />
      <path
        d="M4.5 11.5 L10 12.8 L9.2 14.8 L3.8 13.5 Z M5.5 15.2 L9.6 16.2 L8.9 18 L4.8 17 Z"
        fill="currentColor"
        opacity="0.92"
      />
      <path d="M8.5 22.2 L26.2 22.2" stroke="#18120c" strokeWidth="1.4" />
      <path d="M12.2 10.5 L17.8 11.6" stroke="#18120c" strokeWidth="1.2" />
    </svg>
  );
}

export function HandshakeIcon() {
  return (
    <svg viewBox="0 0 32 32" width={27} height={27} fill="none" aria-hidden="true">
      <path
        d="M3.5 13.5 L8.5 9.5 L13.5 11.5 L17.8 9.2 L23.5 10.2 L28.5 13.8 L25.2 19 L21.2 22.8 C20.3 23.6 19 23.6 18.1 22.8 L16.8 21.6 L15.4 22.8 C14.6 23.5 13.4 23.5 12.6 22.8 L8.2 18.8 L6.2 18.2 Z"
        fill="currentColor"
      />
      <path
        d="M13 11.8 L16.2 14.2 C16.9 14.7 16.8 15.7 16 16.1 L13.2 15.2"
        stroke="#18120c"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M17.2 16.8 L20.4 19.6 M15.2 18.4 L18.2 21.1 M13.4 19.8 L15.8 22"
        stroke="#18120c"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WarHornIcon() {
  return (
    <svg viewBox="0 0 32 32" width={26} height={26} fill="none" aria-hidden="true">
      <path
        d="M23.8 6.8 C25.2 7.2 26.2 8.4 26 9.8 C25.4 14.2 22.8 19.2 18.2 22.4 C14.8 24.8 10.6 25.6 6.4 25.2 C5.6 25.1 5.2 24.2 5.6 23.5 L6.4 22.2 C10.4 21.2 13.8 19.4 16.2 16.6 C18.2 14.2 19.6 10.8 20.6 7.4 C21 6.4 22.4 6.4 23.8 6.8 Z"
        fill="currentColor"
      />
      <ellipse
        cx="23.2"
        cy="8.6"
        rx="2.8"
        ry="1.7"
        transform="rotate(24 23.2 8.6)"
        fill="#24190d"
      />
      <path d="M16.5 16.2 L19.8 19.2" stroke="#18120c" strokeWidth="1.4" />
      <path d="M12.2 20.4 L14.4 23.6" stroke="#18120c" strokeWidth="1.3" />
    </svg>
  );
}

export function SwapBadgeIcon() {
  return (
    <svg viewBox="0 0 16 16" width={11} height={11} fill="none" aria-hidden="true">
      <path
        d="M3 5.5 H12.5 M10 3 L12.8 5.5 L10 8 M13 10.5 H3.5 M6 8 L3.2 10.5 L6 13"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function TacticalActionIcon({ id }: { readonly id: TacticalActionId }) {
  switch (id) {
    case "move":
      return <WingedBootIcon />;
    case "attack":
      return <Swords size={26} aria-hidden="true" />;
    case "search":
      return <Search size={25} aria-hidden="true" />;
    case "open_door":
      return <DoorOpen size={26} aria-hidden="true" />;
    case "trade":
      return <HandshakeIcon />;
    case "make_noise":
      return <Volume2 size={24} aria-hidden="true" />;
    case "interact":
      return <WarHornIcon />;
  }
}
