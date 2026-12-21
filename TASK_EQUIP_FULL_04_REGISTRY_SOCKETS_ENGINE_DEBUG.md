# TASK 04 — Manifesto de Assets, Sockets de Novos Equipamentos e Comandos Debug no Motor

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/equipment/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais (e `@desktop-commander` / `@codebase-memory-mcp` conforme necessário).
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/equip-full-04-registry-sockets-engine-debug` (nunca dê `git checkout` simultaneamente na árvore principal).
- Respeite a arquitetura: `packages/engine/` é 100% puro (zero DOM, React, Three.js ou Socket.IO).
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, valide com `node --test` e `npm run build -w @vigilia/web`, e faça commit em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Contrato Compartilhado (Shared Contract — Idêntico nas 5 Frentes)

### 1. Novos IDs em `EquipmentAssetId` (`apps/web/src/visual/assets/assetManifest.ts`)

- Adicionar `'espada-longa'`, `'pergaminho-feitico'` e `'pergaminho-encantamento'` em `EQUIPMENT_IDS`.
- Em `assetRegistry.ts` (`ENGINE_ITEM_TO_EQUIPMENT_ASSET`):
  - `great_sword` / `espada-longa` → `'espada-longa'`
  - `fireball`, `fire_bolt`, `death_strike`, `inferno`, `lightning_bolt`, `mana_blast`, `pergaminho-feitico` → `'pergaminho-feitico'` (mantendo `'grimorio'` e `'grimorio-azul'` disponíveis como aliases legados)
  - `healing`, `invisibility`, `repulse`, `speed`, `pergaminho-encantamento` → `'pergaminho-encantamento'`

### 2. API Pública de Debug de Equipamentos no Motor (`packages/engine/singleplayer/debugEquipment.ts` reexportado em `packages/engine/singleplayer/index.ts`)

```ts
export interface DebugEquipmentCatalogEntry {
  readonly definitionId: string;
  readonly name: string;
  readonly category: "melee" | "ranged" | "magic" | "shield" | "armor" | "item";
  readonly targetSlot: "hands" | "armor" | "backpack";
}

export function listDebugEquipmentCatalog(): readonly DebugEquipmentCatalogEntry[];

export function debugEquipSurvivorItem(
  state: SoloMatchState,
  options: {
    readonly characterId: string;
    readonly definitionId: string;
    readonly handSlot?: 0 | 1;
  },
): DebugStepSummary;

export function debugClearSurvivorHands(
  state: SoloMatchState,
  characterId: string,
): DebugStepSummary;
```

- Deve manter a imutabilidade do estado, incrementar revisão/telemetria coerentemente com os demais helpers em `packages/engine/singleplayer/`, e nunca corromper inventários de outros sobreviventes.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `apps/web/src/visual/assets/assetManifest.ts`
- `apps/web/src/visual/assets/assetRegistry.ts`
- `apps/web/src/visual/equipment/attachmentConfig.ts`
- `apps/web/src/visual/equipment/index.ts`
- `apps/web/src/visual/equipment/tests/equipment.test.ts`
- `packages/engine/singleplayer/debugEquipment.ts`
- `packages/engine/singleplayer/index.ts`
- `packages/engine/singleplayer/tests/debugEquipment.test.ts`

### PROIBIDO tocar

- `previews/*`, `tools/*` (Tasks 01, 02 e 03)
- `apps/web/src/visual/animations/*` (Task 03)
- `apps/web/src/visual/studio/*`, `apps/web/src/visual/survivors/*` (Task 05)

## Requisitos Detalhados

1. Atualizar `assetManifest.ts` e `assetRegistry.ts` com os 3 novos IDs (`espada-longa`, `pergaminho-feitico`, `pergaminho-encantamento`), mantendo retrocompatibilidade com todos os testes existentes.
2. Atualizar `apps/web/src/visual/equipment/attachmentConfig.ts` com encaixes e overrides de postura (`STANCE_ATTACHMENT_OVERRIDES`) para `espada-longa` (`RightHand`, `handedness: 'right'`, `heavy_2h`), `pergaminho-feitico` (`LeftHand`, `handedness: 'either'`, `magic`) e `pergaminho-encantamento` (`LeftHand`, `handedness: 'either'`, `magic`), preservando `resolveEquipmentLoadout` sem sobreposição de mãos.
3. Implementar `packages/engine/singleplayer/debugEquipment.ts` + reexport em `packages/engine/singleplayer/index.ts`:
   - `listDebugEquipmentCatalog()` lista todos os equipamentos equipáveis definidos no motor (`EQUIPMENT_DEFINITIONS` / catálogo de cartas base), categorizados para uso direto no Debug Director Drawer.
   - `debugEquipSurvivorItem()` equipa qualquer item no slot solicitado (`hands` slot 0 ou 1, `armor` ou `backpack`) de um sobrevivente sem quebrar invariantes de deck ou duplicar `instanceId`.
   - `debugClearSurvivorHands()` esvazia as mãos do sobrevivente para testar o estado `unarmed`.
4. Escrever testes de regressão em `packages/engine/singleplayer/tests/debugEquipment.test.ts` e expandir `apps/web/src/visual/equipment/tests/equipment.test.ts`.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/equipment/tests/equipment.test.ts
node --test packages/engine/singleplayer/tests/debugEquipment.test.ts
npm run build -w @vigilia/web
```
