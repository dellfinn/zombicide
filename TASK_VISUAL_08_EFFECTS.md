# TASK_VISUAL_08_EFFECTS — Agente 08: Marcadores de Mesa e Dados Visuais

- **Branch dedicada**: `feat/visual-effects`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-effects`
- **Diretório exclusivo**: `apps/web/src/visual/effects/`
- **Cartões relacionados**: `C02`, `C06`, `C08`, `C11`, `C13` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `packages/engine/view/types.ts` (`DoorBadgeView`)
- `packages/engine/missions/types.ts` (`MissionObjective`)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-effects"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo, abra uma aba própria (`browser_tabs`).
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26) e `npm run build -w @vigilia/web`.

## 2. Contrato Compartilhado 3D (Idêntico entre os Agentes)

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Camadas Y**:
  - Peças do tabuleiro: topo em `Y = 0`, espessura em `Y ∈ [-DEFAULT_TILE_THICKNESS, 0]` (`DEFAULT_TILE_THICKNESS = 0.16`).
  - Overlays de navegação: `Y ∈ [0.02, 0.06]`.
  - Marcadores 3D de mesa (este módulo): apoiados em `Y = 0` (ou `Y = 0.03` para tokens planos), sem z-fighting com overlays.
- **Escala**: `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada. Origem `(0, 0, 0)` no centro geométrico do tabuleiro.
- **Tipos de fronteira**:
  - `WorldVec3 = readonly [number, number, number]`
  - `ZoneWorldBounds = { zoneId: string; tileId: string; center: WorldVec3; width: number; depth: number; polygon?: readonly WorldVec3[] }`

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/effects/` (`index.ts`, `types.ts`, `README.md`, componentes 3D/HUD de dados, CSS Modules `*.module.css`, utilitários de posicionamento de marcadores, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,camera,survivors,navigation,enemies,hud,lobby}/`, `packages/engine/`, `apps/server/`, arquivos da raiz.

## 4. Requisitos Detalhados

Desenvolver os marcadores 3D de mesa e a bandeja visual de dados (sempre subordinados aos resultados confirmados pelo servidor — nunca sortear resultados oficiais no cliente):

- **Exports obrigatórios em `index.ts`**:
  - `DoorMarker3D` — renderiza portas posicionadas na fronteira entre duas zonas (`open`, `closed`, `locked`), com destaque clicável para emitir intenção de abertura e distinção visual + simbólica.
  - `ObjectiveBeacon3D` — renderiza faróis/objetivos (`lit`, `unlit`, `completed`) com luz quente sutil quando acesos (`C11`, `C13`), além de marcador de carroça/saída quando aplicável.
  - `NoiseToken3D` e `SpawnZoneMarker3D` — tokens de ruído (com contador) e marcadores de zona de invasão (ativa/inativa) apoiados no tabuleiro.
  - `DiceTrayOverlay` — bandeja visual de dados (SVG/CSS animado ou 3D leve) que recebe os valores exatos confirmados pelo servidor (`rolls: number[]`, `threshold: number`, `hits: number`), anima o giro e destaca acertos/erros sem nunca usar `Math.random()` para alterar o valor final.
  - Funções puras de posicionamento (`computeEdgeMidpoint`, `computeMarkerOffset`) e `dispose()` de geometrias/materiais WebGL.
- **Compatível com `frameloop="demand"`**, sem `any`, sem estado global mutável.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/effects/tests/effects.test.ts` cobrindo:
   - `computeEdgeMidpoint` e orientação de `DoorMarker3D` entre zonas adjacentes (horizontal e vertical).
   - Classificação determinística de dados na `DiceTrayOverlay` (acertos vs. erros para limiares 2+..6+, preservando exatamente a ordem e valores recebidos do servidor).
   - Mapeamento de estados de `ObjectiveBeacon3D` (`lit`/`unlit`/`completed`) e contagem de `NoiseToken3D`.
2. Documentar tudo em `apps/web/src/visual/effects/README.md`.
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-effects
   node --test apps/web/src/visual/effects/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-effects` usando o MCP `@Git` e deixar a árvore limpa.
