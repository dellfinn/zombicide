import type { CSSProperties, SVGProps } from "react";
import { GAME_ICONS, type GameIconDefinition, type GameIconName } from "./gameIconsData";

export type { GameIconDefinition, GameIconName };
export { GAME_ICONS };

export interface GameIconProps extends Omit<SVGProps<SVGSVGElement>, "children" | "name"> {
  readonly size?: number | string;
  readonly color?: string;
  readonly strokeWidth?: number | string;
}

export function GameIcon({
  name,
  size = 24,
  color = "currentColor",
  style,
  className,
  strokeWidth: _ignoredStrokeWidth,
  ...rest
}: GameIconProps & { readonly name: GameIconName }) {
  const def: GameIconDefinition = GAME_ICONS[name];
  const mergedStyle: CSSProperties | undefined =
    def.rotate !== undefined
      ? {
          ...style,
          transform:
            typeof style?.transform === "string" && style.transform.length > 0
              ? `${style.transform} rotate(${def.rotate}deg)`
              : `rotate(${def.rotate}deg)`,
        }
      : style;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={def.viewBox}
      fill={color}
      color={color}
      className={className}
      style={mergedStyle}
      data-game-icon={def.source}
      {...rest}
      // Conteúdo SVG estático extraído localmente de game-icons.net.svg.zip
      dangerouslySetInnerHTML={{ __html: def.innerHtml }}
    />
  );
}

function makeIcon(name: GameIconName) {
  function IconComponent(props: GameIconProps) {
    return <GameIcon name={name} {...props} />;
  }
  IconComponent.displayName = `GameIcon(${name})`;
  return IconComponent;
}

export const AlertTriangle = makeIcon("AlertTriangle");
export const ArrowDownUp = makeIcon("ArrowDownUp");
export const Backpack = makeIcon("Backpack");
export const Castle = makeIcon("Castle");
export const Check = makeIcon("Check");
export const CheckCircle2 = makeIcon("CheckCircle2");
export const ChevronDown = makeIcon("ChevronDown");
export const ChevronLeft = makeIcon("ChevronLeft");
export const ChevronRight = makeIcon("ChevronRight");
export const ChevronUp = makeIcon("ChevronUp");
export const Clock = makeIcon("Clock");
export const Compass = makeIcon("Compass");
export const Copy = makeIcon("Copy");
export const Crosshair = makeIcon("Crosshair");
export const Crown = makeIcon("Crown");
export const Dices = makeIcon("Dices");
export const DoorOpen = makeIcon("DoorOpen");
export const Flame = makeIcon("Flame");
export const Footprints = makeIcon("Footprints");
export const LogOut = makeIcon("LogOut");
export const Map = makeIcon("Map");
export const Menu = makeIcon("Menu");
export const Play = makeIcon("Play");
export const RefreshCw = makeIcon("RefreshCw");
export const RotateCcw = makeIcon("RotateCcw");
export const ScrollText = makeIcon("ScrollText");
export const Search = makeIcon("Search");
export const Settings = makeIcon("Settings");
export const Shield = makeIcon("Shield");
export const ShieldAlert = makeIcon("ShieldAlert");
export const Skull = makeIcon("Skull");
export const Sparkles = makeIcon("Sparkles");
export const Swords = makeIcon("Swords");
export const Target = makeIcon("Target");
export const Trash2 = makeIcon("Trash2");
export const Trophy = makeIcon("Trophy");
export const User = makeIcon("User");
export const Users = makeIcon("Users");
export const Volume2 = makeIcon("Volume2");
export const Wifi = makeIcon("Wifi");
export const WifiOff = makeIcon("WifiOff");
export const X = makeIcon("X");
