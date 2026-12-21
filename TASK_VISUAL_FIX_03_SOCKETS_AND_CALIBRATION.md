# TASK 03 — Calibração Real de Sockets, Orientação e Escala de Equipamentos nos 6 Heróis

## Contexto e Regras Obrigatórias

- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/equipment/README.md` antes de começar.
- Use `@Git` para todas as operações Git locais, `@codebase-memory-mcp` para inspecionar referências e `@desktop-commander` para build/testes.
- Crie e trabalhe em um **git worktree dedicado** na branch `feat/visual-fix-03-sockets-and-calibration` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; nunca altere os 12 GLBs de zumbis/necromante nem faça merge automático na `main`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.

## Problema Identificado na Auditoria Visual

No print do usuário (`Baldric` com `besta-orc` no `Debug Studio`), a besta aparece **flutuando/desalinhada fora do eixo natural da palma da mão e apontando para o lado/baixo**. O motivo raiz é que `apps/web/src/visual/equipment/attachmentConfig.ts` usa rotações genéricas (`[Math.PI * 0.45, 0, 0]` / `[Math.PI * 0.5, 0, 0]`) sem calibrar contra os eixos locais reais de `RightHand` / `LeftHand` dos rigs dos 6 heróis (`ann`, `baldric`, `clovis`, `nelly`, `samson`, `silas`).

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

1. **Convenção dos GLBs de equipamento** (Tasks 01 e 02):
   - Armas corpo a corpo, bestas, pergaminhos, tocha e bilis: origem `(0, 0, 0)` na empunhadura, eixo longo / direção de disparo em **`+Y`**.
   - Arcos: origem `(0, 0, 0)` na empunhadura, lâminas em `±Y`, corda em **`-X`**.
   - Escudo: origem `(0, 0, 0)` na alça interna traseira, face frontal em **`+Z`**.
2. **Escala visual coerente em todos os heróis**:
   - `samson` (`1.37m`) deve receber escala proporcional menor para que armas longas (`espada-longa`, `arco-longo`, `besta-orc`) não arrastem no chão nem atravessem a cabeça.
   - Nenhuma arma pode ficar com gap visível da palma da mão (`RightHand` / `LeftHand`).
3. **Exportações preservadas**: manter compatibilidade total com `resolveEquipmentAttachment`, `resolveEquipmentLoadout`, `attachEquipmentToSkeleton`, `clearAttachedEquipment`, `prepareCharacterGltfHierarchy`, `attachNecromancerSignatureProps`.

## Ownership Exclusivo de Arquivos

### Permitido criar / editar

- `apps/web/src/visual/equipment/attachmentConfig.ts`
- `apps/web/src/visual/equipment/attachEquipment.ts`
- `apps/web/src/visual/equipment/tests/equipment.test.ts`
- `apps/web/src/visual/equipment/tests/socketOrientation.test.ts`

### PROIBIDO tocar

- `previews/equipamentos/*`, `tools/blender-equipment/*` (Tasks 01 e 02)
- `previews/animacoes/*`, `tools/blender-characters/*`, `tests/visual-equipment-qa.spec.ts`, `previews/qa-visual/*` (Task 04)
- `apps/web/src/visual/studio/*`, `apps/web/src/visual/survivors/*`
- `packages/engine/*`, `apps/server/*`

## Requisitos Detalhados

1. Inspecionar os vetores locais e mundiais (`restLocalQuat` / `restWorldQuat` / `bone.scale`) de `RightHand` e `LeftHand` nos 6 GLBs de `previews/herois/*.glb` e `previews/animacoes/*.glb`.
2. Recalibrar `DEFAULT_EQUIPMENT_ATTACHMENTS`, `STANCE_ATTACHMENT_OVERRIDES` e `CHARACTER_SCALE_OVERRIDES` em `attachmentConfig.ts` para cada família de equipamento:
   - **Espadas / Adaga / Machado / Martelo / Espada Longa** (`sword_1h`, `heavy_2h`): empunhadura encaixada dentro da palma, lâmina saindo para frente/cima no prolongamento natural do punho (sem atravessar o antebraço).
   - **Escudo** (`sword_shield`): alça colada à `LeftHand`, face frontal voltada para fora/frente protegendo o tronco.
   - **Arcos** (`bow`): empunhadura na `LeftHand`, arco vertical alinhado ao braço estendido, corda voltada para o peito/mão direita.
   - **Bestas** (`crossbow` — especialmente `besta-orc`): coronha encaixada na `RightHand`, eixo de disparo apontando na direção frontal do olhar do personagem (`+Z` do rig em repouso), topo/trilho para cima.
   - **Magia / Pergaminhos / Tocha / Bilis** (`magic`): segurados na altura da mão em frente ao corpo sem encostar no rosto ou mangas.
3. Em `attachEquipment.ts`, garantir que o `holder` normalize corretamente caso o osso pai possua escala não unitária (evitando esticar/exagerar o equipamento!).
4. Criar `apps/web/src/visual/equipment/tests/socketOrientation.test.ts` testando matematicamente (com `THREE.Object3D` + os ossos reais lidos de `previews/herois/*.glb`) que:
   - O vetor frontal de cada arma (`+Y` local, `+Z` no escudo) aponta para o hemisfério frontal/superior esperado em cada um dos 6 heróis.
   - A distância do ponto de empunhadura até a origem de `RightHand`/`LeftHand` é `<= 0.08m`.
   - A escala mundial efetiva de `espada-longa`, `besta-orc` e `escudo` permanece proporcional à altura de cada herói.
5. Fazer commit em Conventional Commits via `@Git` na branch `feat/visual-fix-03-sockets-and-calibration`.

## Verificação Obrigatória

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/equipment/tests/equipment.test.ts apps/web/src/visual/equipment/tests/socketOrientation.test.ts
npm run build -w @vigilia/web
```
