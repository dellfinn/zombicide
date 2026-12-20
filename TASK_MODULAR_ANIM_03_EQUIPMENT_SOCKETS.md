# TASK 03 — Sistema Modular de Sockets e Acoplamento Independente de Equipamentos

## Contexto e Regras Obrigatórias
- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/equipment/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais.
- Crie e trabalhe em um **git worktree dedicado** com branch própria: `feat/modular-anim-03-equipment-sockets` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; nunca altere `packages/engine/`, `apps/server/`, `previews/` ou outros módulos de `apps/web/src/visual/`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, faça commits pequenos em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Problema a Resolver
Todos os personagens devem poder equipar qualquer arma ou item independentemente do modelo corporal, sem que armas façam parte fixa do corpo. Hoje `attachmentConfig.ts` aplica um único `rotationOffset` estático por arma, sem levar em conta:
1. A postura ativa (`EquipmentStance`: arco, espada, escudo, arma pesada, besta, magia).
2. A mão esquerda quando um item `'either'` vai no Slot 2 (espelhamento de rotação/posição em `LeftHand` vs `RightHand`, ex.: duas adagas ou duas espadas).
3. Proporções de escala por herói (ex.: Samson 1.37m vs Silas 1.92m) e acoplamento de loadout completo (mão direita + mão esquerda + acessórios de costas como aljava/escudo).

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

### 1. Posturas de Equipamento (`EquipmentStance`)
```ts
export type EquipmentStance =
  | 'unarmed'       // Sem arma equipada
  | 'sword_1h'      // espada, espada-curta, adaga, machado (1 mão)
  | 'heavy_2h'      // martelo, machado-duplo (arma pesada)
  | 'sword_shield'  // qualquer arma 1M + escudo, ou apenas escudo na mão esquerda
  | 'bow'           // arco-curto, arco-longo (arco na LeftHand, saque na RightHand)
  | 'crossbow'      // besta, besta-de-mao, besta-de-repeticao, besta-orc
  | 'magic'         // grimorio, grimorio-azul, pergaminho, tocha, bilis-de-dragao ou conjuração
```
*(Nota de isolamento entre branches: para evitar acoplamento circular antes do merge com o Agente 2, defina `export type EquipmentAttachmentStance = 'unarmed' | 'sword_1h' | 'heavy_2h' | 'sword_shield' | 'bow' | 'crossbow' | 'magic'` compatível estruturalmente com `EquipmentStance` do Agente 2.)*

### 2. Sockets Canônicos do Esqueleto
- `RightHand`, `LeftHand`, `Spine`, `Chest`, `Hips`, `Head`.
- Convenção dos GLBs em `previews/equipamentos/*.glb`:
  - `espada`, `espada-curta`, `adaga`, `machado`, `machado-duplo`, `martelo`: empunhadura na origem `(0,0,0)`, lâmina/cabeça ao longo de `+Y`.
  - `arco-curto`, `arco-longo`: empunhadura na origem `(0,0,0)`, lâminas do arco em `±Y`, corda voltada para `-X`.
  - `escudo`: face frontal em `+Z`.

### 3. API Pública Exportada por `apps/web/src/visual/equipment/index.ts`
- Manter 100% compatíveis todas as exportações existentes (`DEFAULT_EQUIPMENT_ATTACHMENTS`, `DEFAULT_PRESENTATION_NODES`, `CHARACTER_EQUIPMENT_OVERRIDES`, `resolveEquipmentAttachment`, `prepareCharacterGltfHierarchy`, `findSkeletonBone`, `clearAttachedEquipment`, `attachEquipmentToSkeleton`, `attachNecromancerSignatureProps`).
- Evoluir `resolveEquipmentAttachment` mantendo compatibilidade com chamadas de 2 ou 3 argumentos:
  ```ts
  export function resolveEquipmentAttachment(
    characterId: string,
    equipmentId: EquipmentAssetId,
    slotIndex?: number,
    stance?: EquipmentAttachmentStance,
  ): EquipmentAttachmentConfig
  ```
- Exportar utilitário de resolução de loadout para 2 mãos + conflitos de mão (ex.: se o jogador equipar `arco-curto` no slot 0, ele sempre ocupa `LeftHand`; se equipar `escudo` no slot 0 e `espada` no slot 1, o escudo vai para `LeftHand` e a espada para `RightHand` sem sobrepor na mesma mão!):
  ```ts
  export interface ResolvedEquippedSlot {
    readonly equipmentId: EquipmentAssetId
    readonly slotIndex: number
    readonly config: EquipmentAttachmentConfig
  }

  export function resolveEquipmentLoadout(
    characterId: string,
    equippedItemIds: readonly EquipmentAssetId[],
    stance?: EquipmentAttachmentStance,
  ): readonly ResolvedEquippedSlot[]
  ```

## Ownership Exclusivo de Arquivos

### Permitido criar / editar
- `apps/web/src/visual/equipment/attachmentConfig.ts`
- `apps/web/src/visual/equipment/attachEquipment.ts`
- `apps/web/src/visual/equipment/index.ts`
- `apps/web/src/visual/equipment/README.md`
- `apps/web/src/visual/equipment/tests/equipment.test.ts`

### PROIBIDO tocar
- `apps/web/src/visual/animations/*` (Agente 2)
- `apps/web/src/visual/survivors/*` e `apps/web/src/visual/studio/*` (Agente 4)
- `apps/web/src/visual/enemies/*`
- `previews/*`, `tools/*`, `packages/engine/*`, `apps/server/*`.

## Requisitos Detalhados
1. **Resolução inteligente de mãos em `resolveEquipmentLoadout`**:
   - Nunca sobrepor dois itens na mesma mão (`RightHand` ou `LeftHand`) quando ambos têm `visibleWhenEquipped: true`.
   - Exemplo crítico: se `equippedItemIds = ['escudo', 'espada']`, `escudo` (`handedness: 'left'`) fica em `LeftHand` e `espada` (`handedness: 'either'`) fica automaticamente em `RightHand` (e não em `LeftHand` só porque estava no índice 1!).
   - Exemplo 2: se `equippedItemIds = ['adaga', 'adaga']`, a primeira vai para `RightHand` e a segunda vai para `LeftHand` com rotação/offset espelhado corretamente para mão esquerda.
   - Exemplo 3: se `equippedItemIds = ['arco-curto']`, o arco vai para `LeftHand` com orientação vertical (`+Y` para cima, corda `-X` para trás).
2. **Overrides por postura (`STANCE_ATTACHMENT_OVERRIDES`) e por mão esquerda (`LEFT_HAND_MIRROR`)**:
   - Permitir ajustes finos de `positionOffset` / `rotationOffset` por `(equipmentId, stance)` e espelhamento limpo quando um item `'either'` é montado em `LeftHand`.
   - Manter `CHARACTER_EQUIPMENT_OVERRIDES` focado apenas em escala proporcional do personagem (ex.: Samson `scale: 0.88–0.92`, Silas `scale: 1.02`) — nunca hardcoded para uma única arma do herói, pois qualquer herói pode usar qualquer arma!
3. **Limpeza defensiva em `attachEquipment.ts`**:
   - Garantir que `clearAttachedEquipment(root)` libere corretamente os grupos anexados sem afetar os ossos do esqueleto nem causar memory leaks em trocas repetidas de equipamento.
   - Manter `prepareCharacterGltfHierarchy` ocultando quaisquer `presentationNodes` residuais defensivamente.
4. **Documentação e Testes de Regressão**:
   - Atualizar `apps/web/src/visual/equipment/README.md` com o contrato de `resolveEquipmentLoadout`, espelhamento de mão esquerda e overrides por postura.
   - Expandir `apps/web/src/visual/equipment/tests/equipment.test.ts` cobrindo:
     - `['escudo', 'espada']` e `['espada', 'escudo']` sempre alocam mãos distintas (`LeftHand` + `RightHand`).
     - `['adaga', 'adaga']` aloca `RightHand` + `LeftHand` com espelhamento consistente.
     - Todos os 6 heróis (`ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`) conseguem equipar `arco-curto`, `espada`, `escudo`, `grimorio`, `martelo` e `adaga` com `visibleWhenEquipped === true`.
     - Trocar equipamentos sequencialmente (`clearAttachedEquipment` + `attachEquipmentToSkeleton`) não deixa resíduos na árvore Three.js.

## Verificação Obrigatória
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/equipment/tests/equipment.test.ts
node --test apps/web/src/tests/equippedModels.test.ts
npm run build -w @vigilia/web
```
