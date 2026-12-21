# Kit UI Medieval Sombrio (`apps/web/src/visual/ui/`)

Biblioteca reutilizável de componentes visuais (inspiração _Baldur's Gate 3_ adaptada às regras de _Zombicide: Black Plague_), 100% offline com molduras **9-slice SVG**, texturas **tileable SVG** (obsidiana e pergaminho) e animações em CSS Modules.

## Assets (`assets/`)

- `frame-bronze-9slice.svg` — Moldura padrão em bronze e ouro (escala sem distorcer cantos via `border-image-slice: 24`).
- `frame-crimson-9slice.svg` — Moldura carmesim para alertas, _Double Spawn_, _Extra Activation_ e _Aaahh!!_.
- `frame-arcane-9slice.svg` — Moldura violeta/esmeralda para eventos de _Necromante_.
- `texture-obsidian.svg` e `texture-parchment.svg` — Texturas leves _tileable_ com ruído orgânico.
- `end-turn-emblem.svg` — Emblema circular dourado do botão `EndTurnButton`.

## Componentes prontos

- **Containers e controles**: `OrnateFrame`, `OrnateButton`, `EndTurnButton`, `OrnateDialog`, `OrnatePopover`.
- **Indicadores Black Plague**: `HealthPips` (3 de vida), `ActionPips` (PA), `DangerBadge` (Perigo da Mesa), `DangerTrackBar` (0–43 XP em 4 cores).
- **Overlays animados (8 estados)**: `SpawnCardOverlay` (Normal e _Double Spawn_ `×2`/`×4`), `ExtraActivationBanner`, `NecromancerSpawnOverlay`, `SearchRevealOverlay` (Equipamento e _Aaahh!!_), `CombatDiceOverlay`, `ArmorRollOverlay` (com rerrolagem de Escudo).

## Cursores SVG contextuais (`cursor/` + `public/cursors/`)

Conjunto de 5 cursores medievais em SVG (`32×32`, `viewBox="0 0 64 64"`) servidos em `apps/web/public/cursors/` e aplicados globalmente via `apps/web/src/visual/ui/cursor/gameCursor.css` com fallback nativo:

- `cursor-default.svg` (`--game-cursor-default`, hotspot `4 3`) — seta gótica em aço e bronze (navegação e HUD).
- `cursor-pointer.svg` (`--game-cursor-pointer`, hotspot `7 5`) — manopla dourada apontando (botões, links, seletores e cartas).
- `cursor-grab.svg` (`--game-cursor-grab`, hotspot `16 16`) — manopla de ferro e bronze em pegada (`data-cursor="grab"` ao arrastar a câmera na mesa 3D).
- `cursor-attack.svg` (`--game-cursor-attack`, hotspot `4 4`) — espada medieval com aura carmesim (`data-cursor="attack"` quando há inimigo selecionado como alvo).
- `cursor-disabled.svg` (`--game-cursor-disabled`, hotspot `16 16`) — selo medieval de bloqueio (`:disabled`, `aria-disabled="true"` e `data-cursor="disabled"`).

Contrato público em `apps/web/src/visual/ui/cursor/cursors.ts`: `GAME_CURSORS`, `GAME_CURSOR_LIST`, `buildCursorCssValue(kind, baseUrl?)` e `resolveGameCursor(context)`.

## Prévia interativa no navegador

Com `npm run dev` rodando, abra: `http://localhost:5173/preview-ui-kit.html`.
