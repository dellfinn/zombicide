# TASK_VISUAL_05_ENEMIES — Agente 04: Enemy Miniatures & Horde Visuals

- **Branch dedicada**: `feat/visual-enemies`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-enemies`
- **Diretório exclusivo**: `apps/web/src/visual/enemies/`
- **Cartões relacionados**: `C02`, `C08`, `C09`, `C10` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `packages/engine/enemies/index.ts` e `packages/engine/enemies/types.ts`
- `packages/engine/view/types.ts` (`ZoneViewModel`)
- `apps/web/src/Board.tsx` (apenas como referência das proporções do peão inimigo atual; **não editar**)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-enemies"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo, abra uma aba própria (`browser_tabs`).
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26) e `npm run build -w @vigilia/web`.

## 2. Contrato Compartilhado 3D (Idêntico entre os Agentes)

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Camadas Y**:
  - Peças do tabuleiro: topo em `Y = 0`, espessura em `Y ∈ [-DEFAULT_TILE_THICKNESS, 0]` (`DEFAULT_TILE_THICKNESS = 0.16`).
  - Overlays de navegação: `Y ∈ [0.02, 0.06]`.
  - Base das miniaturas (este módulo): apoiada exatamente em `Y = 0`.
- **Escala**: `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada. Origem `(0, 0, 0)` no centro geométrico do tabuleiro.
- **Rotação**: `QuarterTurn = 0 | 90 | 180 | 270` graus horários olhando de `+Y` para baixo. Conversão: `rotationY = -(rotation * Math.PI) / 180`.
- **Tipos de fronteira**:
  - `WorldVec3 = readonly [number, number, number]`
  - `ZoneWorldBounds = { zoneId: string; tileId: string; center: WorldVec3; width: number; depth: number; polygon?: readonly WorldVec3[] }`

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/enemies/` (`index.ts`, `types.ts`, `README.md`, componentes, utilitários de layout de horda, geometrias procedurais/GLB fallback, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,camera,survivors,navigation,hud,lobby,effects}/`, `packages/engine/`, `apps/server/`, arquivos da raiz.

## 4. Requisitos Detalhados

Desenvolver o sistema de miniaturas tridimensionais dos inimigos/horda em React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7):

- **Exports obrigatórios em `index.ts`**: `EnemyMiniature`, `EnemyHordeGroup`, `computeEnemySlotOffsets`, `summarizeEnemyCrowd` e contratos TypeScript necessários.
- **Diferenciação visual por categoria/arquétipo**:
  - Silhuetas, escalas e cores de base distintas para arquétipos (ex.: `walker`, `runner`, `fatty`, `abomination`, `necromancer` + fallback genérico), compatíveis com `EnemyState` / `EnemyDefinition` de `packages/engine/enemies/`.
  - Suporte opcional a `modelUrl` GLB/GLTF com fallback procedural reutilizando geometrias/materiais (`InstancedMesh` ou cache compartilhado com `dispose()`).
- **Aglomeração e legibilidade (`C02`, `C09`, `C10`)**:
  - Função pura `computeEnemySlotOffsets` que distribui inimigos na zona sem sobrepor sobreviventes (aceitando `occupiedSlots` ou área reservada) e gera badge de contagem agrupada por tipo quando a zona exceder o limite visual.
- **Estados e animações puramente visuais** (compatíveis com `frameloop="demand"`):
  - Alvo destacado em combate, recebimento de dano, eliminação (desaparecimento limpo), deslocamento e ataque da horda — sempre guiados por estado/eventos confirmados pelo servidor.
- **Não implementar** IA de horda ou regras de dano. Sem `any`, sem estado global mutável.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/enemies/tests/enemies.test.ts` cobrindo:
   - Diferenciação de specs visuais (escala, raio de base, cor) por arquétipo + fallback para tipo desconhecido.
   - `computeEnemySlotOffsets` para 1, 5, 12 e 25 inimigos na mesma zona (determinismo, sem colisão, respeito a `ZoneWorldBounds`).
   - `summarizeEnemyCrowd` contabilizando corretamente por tipo em zonas cheias.
2. Documentar tudo em `apps/web/src/visual/enemies/README.md`.
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-enemies
   node --test apps/web/src/visual/enemies/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-enemies` usando o MCP `@Git` e deixar a árvore limpa.
