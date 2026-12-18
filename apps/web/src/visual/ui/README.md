# Kit UI Medieval Sombrio (`apps/web/src/visual/ui/`)

Biblioteca reutilizável de componentes visuais (inspiração *Baldur's Gate 3* adaptada às regras de *Zombicide: Black Plague*), 100% offline com molduras **9-slice SVG**, texturas **tileable SVG** (obsidiana e pergaminho) e animações em CSS Modules.

## Assets (`assets/`)
- `frame-bronze-9slice.svg` — Moldura padrão em bronze e ouro (escala sem distorcer cantos via `border-image-slice: 24`).
- `frame-crimson-9slice.svg` — Moldura carmesim para alertas, *Double Spawn*, *Extra Activation* e *Aaahh!!*.
- `frame-arcane-9slice.svg` — Moldura violeta/esmeralda para eventos de *Necromante*.
- `texture-obsidian.svg` e `texture-parchment.svg` — Texturas leves *tileable* com ruído orgânico.
- `end-turn-emblem.svg` — Emblema circular dourado do botão `EndTurnButton`.

## Componentes prontos
- **Containers e controles**: `OrnateFrame`, `OrnateButton`, `EndTurnButton`, `OrnateDialog`, `OrnatePopover`.
- **Indicadores Black Plague**: `HealthPips` (3 de vida), `ActionPips` (PA), `DangerBadge` (Perigo da Mesa), `DangerTrackBar` (0–43 XP em 4 cores).
- **Overlays animados (8 estados)**: `SpawnCardOverlay` (Normal e *Double Spawn* `×2`/`×4`), `ExtraActivationBanner`, `NecromancerSpawnOverlay`, `SearchRevealOverlay` (Equipamento e *Aaahh!!*), `CombatDiceOverlay`, `ArmorRollOverlay` (com rerrolagem de Escudo).

## Prévia interativa no navegador
Com `npm run dev` rodando, abra: `http://localhost:5173/preview-ui-kit.html`.
