# TASK_VISUAL_02_CAMERA — Agente 02: Camera Controller

- **Branch dedicada**: `feat/visual-camera`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-camera`
- **Diretório exclusivo**: `apps/web/src/visual/camera/`
- **Cartões relacionados**: `C02`, `C14` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `apps/web/src/Board.tsx` (apenas como referência da câmera ortográfica atual; **não editar**)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-camera"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo para inspeção visual/screenshots, abra uma aba própria (`browser_tabs`) para não colidir com outros agentes paralelos.
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26 executa `.ts` nativamente) e `npm run build -w @vigilia/web`.

## 2. Contrato Compartilhado 3D (Idêntico entre os 4 Agentes)

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Camadas Y**:
  - Peças do tabuleiro: topo exatamente em `Y = 0`, espessura em `Y ∈ [-DEFAULT_TILE_THICKNESS, 0]` (`DEFAULT_TILE_THICKNESS = 0.16`).
  - Overlays de navegação (Agente 05): `Y ∈ [0.02, 0.06]`.
  - Base das miniaturas (Agente 03): apoiada em `Y = 0`.
- **Escala**: `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada (alinhado com `apps/web/src/Board.tsx`). Origem `(0, 0, 0)` no centro geométrico do tabuleiro.
- **Rotação**: `QuarterTurn = 0 | 90 | 180 | 270` graus horários olhando de `+Y` para baixo (compatível com `packages/engine/board/`). Conversão para Three.js: `rotationY = -(rotation * Math.PI) / 180`.
- **Tipos de fronteira**:
  - `WorldVec3 = readonly [number, number, number]`
  - `ZoneWorldBounds = { zoneId: string; tileId: string; center: WorldVec3; width: number; depth: number; polygon?: readonly WorldVec3[] }`
  - `BoardBounds = { width: number; depth: number; center: WorldVec3 }`

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/camera/` (`index.ts`, `types.ts`, `README.md`, componentes, matemática de enquadramento/limites, cena de teste independente e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,survivors,navigation}/`, `packages/engine/`, `apps/server/`, `package.json`, `package-lock.json`, `Dockerfile`, `compose.yaml`, `.github/`.

## 4. Requisitos Detalhados

Desenvolver o sistema independente de câmera para tabuleiros Three.js / React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7):

- **Exports obrigatórios em `index.ts`**:
  - `CameraController`
  - `CameraProvider`
  - `useBoardCamera`
  - `focusEntity`
  - `focusZone`
  - `resetCamera`
  - `fitBoard`
- **Funcionalidades**:
  - Câmera ortográfica com perspectiva superior configurável (ângulo polar limitado para nunca inverter ou atravessar o tabuleiro).
  - Zoom pelo scroll do mouse e por gesto de pinça (touch).
  - Pan pelo mouse e por toque, respeitando limites mínimos/máximos de pan e zoom proporcionais ao tamanho do tabuleiro (`BoardBounds`).
  - Rotação controlada (incluindo atalhos ou passos configuráveis).
  - Centralização automática, `resetCamera`, `fitBoard` (adaptação automática ao tamanho do mapa e redimensionamento de viewport).
  - `focusEntity(position, options?)` e `focusZone(bounds, options?)` com transições suaves (compatível com `frameloop="demand"`, chamando `invalidate()` somente enquanto a animação está ativa).
  - Separação estrita entre clique e arraste (threshold configurável + flag/helper `wasDragGesture`) para que nenhum movimento de câmera cause seleção acidental de zona ou miniatura.
  - Garantir que controles da interface HTML (overlay/HUD) não interfiram nos controles do tabuleiro (ignorando eventos originados fora do canvas ou sobre elementos interativos HTML).
  - Criar uma cena de teste independente (`CameraTestScene.tsx`) utilizando geometrias simples.
- **Não implementar** movimentação de personagens ou regras de jogo.
- **Sem `any`**, sem estado global mutável, com `dispose()` / cleanup de listeners ao desmontar.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/camera/tests/camera.test.ts` cobrindo:
   - Cálculo de `fitBoard` para mapas de dimensões distintas (`1×2`, `2×2`, `3×3`) e viewports desktop/mobile.
   - Clamping de zoom mínimo/máximo, ângulo polar e limites de pan dentro de `BoardBounds`.
   - Classificação clique vs. arraste (arrastar câmera nunca dispara seleção acidental).
   - Alvos e interpolação de `focusEntity`, `focusZone` e `resetCamera`.
2. Documentar tudo em `apps/web/src/visual/camera/README.md` (responsabilidade, contratos públicos, dependências, exemplo de uso, eventos, testes, limitações, integração pendente).
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-camera
   node --test apps/web/src/visual/camera/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-camera` usando o MCP `@Git` e deixar a árvore limpa.
