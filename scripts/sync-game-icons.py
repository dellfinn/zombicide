#!/usr/bin/env python3
"""
Gera apps/web/src/visual/icons/gameIconsData.ts a partir de game-icons.net.svg.zip.
Extrai apenas os SVGs usados no jogo (com fill="currentColor") mantendo o bundle leve e 100% offline.
Para adicionar qualquer outro dos 4.180 ícones do zip, basta incluí-lo em ICON_MAP e rodar este script.
"""

from __future__ import annotations

import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ZIP_PATH = ROOT / "game-icons.net.svg.zip"
OUT_DATA = ROOT / "apps" / "web" / "src" / "visual" / "icons" / "gameIconsData.ts"

# Mapeamento: Nome do componente React -> (nome do arquivo SVG no zip, rotação opcional em graus)
ICON_MAP: dict[str, tuple[str, int]] = {
    "AlertTriangle": ("hazard-sign", 0),
    "ArrowDownUp": ("vertical-flip", 0),
    "Backpack": ("knapsack", 0),
    "Castle": ("castle", 0),
    "Check": ("check-mark", 0),
    "CheckCircle2": ("confirmed", 0),
    "ChevronDown": ("plain-arrow", 0),
    "ChevronLeft": ("plain-arrow", 90),
    "ChevronUp": ("plain-arrow", 180),
    "ChevronRight": ("plain-arrow", 270),
    "Clock": ("hourglass", 0),
    "Compass": ("compass", 0),
    "Copy": ("files", 0),
    "Crosshair": ("crosshair", 0),
    "Crown": ("crown", 0),
    "Dices": ("rolling-dices", 0),
    "DoorOpen": ("wooden-door", 0),
    "Flame": ("fire", 0),
    "Footprints": ("footsteps", 0),
    "LogOut": ("exit-door", 0),
    "Map": ("treasure-map", 0),
    "Menu": ("hamburger-menu", 0),
    "Play": ("play-button", 0),
    "RefreshCw": ("clockwise-rotation", 0),
    "RotateCcw": ("anticlockwise-rotation", 0),
    "ScrollText": ("scroll-quill", 0),
    "Search": ("magnifying-glass", 0),
    "Settings": ("cog", 0),
    "Shield": ("bordered-shield", 0),
    "ShieldAlert": ("cracked-shield", 0),
    "Skull": ("death-skull", 0),
    "Sparkles": ("sparkles", 0),
    "Swords": ("crossed-swords", 0),
    "Target": ("bullseye", 0),
    "Trash2": ("trash-can", 0),
    "Trophy": ("trophy-cup", 0),
    "User": ("hooded-figure", 0),
    "Users": ("three-friends", 0),
    "Volume2": ("megaphone", 0),
    "Wifi": ("aerial-signal", 0),
    "WifiOff": ("unplugged", 0),
    "X": ("cancel", 0),
}


def extract_inner_svg(raw_svg: str) -> tuple[str, str]:
    vb_match = re.search(r'viewBox="([^"]+)"', raw_svg)
    view_box = vb_match.group(1) if vb_match else "0 0 512 512"
    inner = re.sub(r"^.*?<svg[^>]*>", "", raw_svg, count=1, flags=re.S)
    inner = re.sub(r"</svg>\s*$", "", inner, count=1, flags=re.S).strip()
    # Substitui preenchimento preto fixo por currentColor para herdar a cor do CSS
    inner = re.sub(r'fill="#(?:000|000000)"', 'fill="currentColor"', inner, flags=re.I)
    return view_box, inner


def main() -> None:
    if not ZIP_PATH.exists():
        raise FileNotFoundError(f"Arquivo não encontrado: {ZIP_PATH}")

    with zipfile.ZipFile(ZIP_PATH) as zf:
        by_stem: dict[str, str] = {}
        for name in zf.namelist():
            if not name.endswith(".svg"):
                continue
            stem = name.rsplit("/", 1)[-1][:-4]
            by_stem.setdefault(stem, name)

        records: dict[str, dict[str, object]] = {}
        for export_name, (stem, rotate) in sorted(ICON_MAP.items()):
            zip_member = by_stem.get(stem)
            if not zip_member:
                raise KeyError(f"Ícone '{stem}' (para {export_name}) não encontrado no zip.")
            raw_svg = zf.read(zip_member).decode("utf-8")
            view_box, inner = extract_inner_svg(raw_svg)
            entry: dict[str, object] = {
                "viewBox": view_box,
                "innerHtml": inner,
                "source": stem,
            }
            if rotate:
                entry["rotate"] = rotate
            records[export_name] = entry

    OUT_DATA.parent.mkdir(parents=True, exist_ok=True)
    ts_content = (
        "// Arquivo gerado automaticamente por scripts/sync-game-icons.py a partir de game-icons.net.svg.zip.\n"
        "// Licença dos ícones: CC BY 3.0 (https://game-icons.net/).\n\n"
        "export interface GameIconDefinition {\n"
        "  readonly viewBox: string\n"
        "  readonly innerHtml: string\n"
        "  readonly source: string\n"
        "  readonly rotate?: number\n"
        "}\n\n"
        f"export const GAME_ICONS = {json.dumps(records, ensure_ascii=False, indent=2)} as const satisfies Record<string, GameIconDefinition>\n\n"
        "export type GameIconName = keyof typeof GAME_ICONS\n"
    )
    OUT_DATA.write_text(ts_content, encoding="utf-8")
    print(f"Gerado {OUT_DATA} com {len(records)} ícones de game-icons.net.")


if __name__ == "__main__":
    main()
