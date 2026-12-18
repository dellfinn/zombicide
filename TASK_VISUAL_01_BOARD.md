# TASK_VISUAL_01_BOARD — Agente 01: Board Renderer

- **Branch dedicada**: `feat/visual-board`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-board`
- **Diretório exclusivo**: `apps/web/src/visual/board/`
- **Cartões relacionados**: `C01`, `C02` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `references/map/README.md` e as imagens reais em `references/map/`
- `packages/engine/board/index.ts` e `packages/engine/board/types.ts`
- `apps/web/src/Board.tsx` e `apps/web/src/Mission.tsx` (apenas como referência de leitura; **não editar**)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-board"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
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
- **Reuso do motor**: compatível com `QuarterTurn`, `PlacedTile`, `TileDefinition` e `AssembledZoneLayout` de `packages/engine/board/`.

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/board/` (`index.ts`, `types.ts`, `README.md`, componentes, utilitários de coordenadas/texturas, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{camera,survivors,navigation}/`, `packages/engine/`, `apps/server/`, `package.json`, `package-lock.json`, `Dockerfile`, `compose.yaml`, `.github/`.

## 4. Requisitos Detalhados

Desenvolver o renderizador tridimensional modular do tabuleiro em React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7) sem remover `Board.tsx` nem `Mission.tsx`:

- **Componentes**: `BoardRenderer` (aceitando `children` para receber objetos dos demais agentes) e `BoardTile`.
- **Texturas**: carregador de texturas com cache compartilhado, carregamento progressivo, indicador visual claro de textura ausente/erro (sem esticar imagens incompletas e sem inventar áreas sem referência) e `dispose()` controlado ao desmontar ou trocar configuração.
- **Geometria e posicionamento modular**:
  - Espessura física das peças (`DEFAULT_TILE_THICKNESS = 0.16`) com topo em `Y = 0`.
  - Alinhamento preciso entre peças sem emendas indevidas.
  - Suporte a múltiplas dimensões de tabuleiro (ex.: `1×2`, `2×2`, `2×3`, `3×3`).
  - Controle de orientação com rotação em quartos de volta (`0 | 90 | 180 | 270`), preservando a orientação correta das texturas e proporções originais.
- **Conversão de coordenadas (funções puras testáveis)**:
  - Conversão determinística entre coordenadas locais da peça/zona (`col`, `row`, `localX`, `localY`, `gridSize`, `rotation`) e coordenadas globais Three.js (`WorldVec3` e `ZoneWorldBounds`).
  - Cálculo de `BoardBounds` (largura, profundidade, centro) para consumo direto pelo `CameraController`.
- **Iluminação e sombras**: iluminação quente medieval configurável + sombras suaves.
- **Contrato de cada peça**: `id`, `face`, `coord` (`col`, `row`), `orientation` (`QuarterTurn`), `textureRef`, `size` (`dimension`), `loadingState` (`idle | loading | loaded | missing | error`).
- **Offline-first**: funcionar sem conexão com o servidor.
- **Sem `any`**, sem estado global mutável, compatível com `frameloop="demand"`.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/board/tests/board.test.ts` cobrindo:
   - Tabuleiros com dimensões diferentes (`2×2`, `2×3`, `3×3`) e centralização em `(0, 0, 0)`.
   - Conversão local ↔ global para as 4 rotações (`0°`, `90°`, `180°`, `270°`) e preservação de orientação.
   - Troca de configuração de tabuleiro sem duplicação de entradas de cache e descarte (`dispose`) de recursos.
   - Tratamento de textura ausente/erro (`missing` / `error`) sem quebrar o layout.
2. Documentar tudo em `apps/web/src/visual/board/README.md` (responsabilidade, contratos públicos, dependências, exemplo de uso, eventos, testes, limitações, integração pendente).
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-board
   node --test apps/web/src/visual/board/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-board` usando o MCP `@Git` e deixar a árvore limpa.
