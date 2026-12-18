# TASK_VISUAL_03_SURVIVORS — Agente 03: Survivor Miniatures

- **Branch dedicada**: `feat/visual-survivors`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-survivors`
- **Diretório exclusivo**: `apps/web/src/visual/survivors/`
- **Cartões relacionados**: `C02`, `C03` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `references/characters/` (consulte os arquivos realmente existentes antes de definir paletas/identidades visuais)
- `packages/engine/view/types.ts` (para alinhar com `ZoneViewModel` e `CharacterSheetViewModel`)
- `apps/web/src/Board.tsx` (apenas como referência das proporções do peão atual; **não editar**)

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-survivors"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo para inspeção visual/screenshots, abra uma aba própria (`browser_tabs`) para não colidir com outros agentes paralelos.
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26 executa `.ts` nativamente) e `npm run build -w @vigilia/web`.

## 2. Contrato Compartilhado 3D (Idêntico entre os 4 Agentes)

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Camadas Y**:
  - Peças do tabuleiro: topo exatamente em `Y = 0`, espessura em `Y ∈ [-DEFAULT_TILE_THICKNESS, 0]` (`DEFAULT_TILE_THICKNESS = 0.16`).
  - Overlays de navegação (Agente 05): `Y ∈ [0.02, 0.06]`.
  - Base das miniaturas (este módulo): apoiada exatamente em `Y = 0`.
- **Escala**: `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada (alinhado com `apps/web/src/Board.tsx`). Origem `(0, 0, 0)` no centro geométrico do tabuleiro.
- **Rotação**: `QuarterTurn = 0 | 90 | 180 | 270` graus horários olhando de `+Y` para baixo. Conversão para Three.js: `rotationY = -(rotation * Math.PI) / 180`.
- **Tipos de fronteira**:
  - `WorldVec3 = readonly [number, number, number]`
  - `ZoneWorldBounds = { zoneId: string; tileId: string; center: WorldVec3; width: number; depth: number; polygon?: readonly WorldVec3[] }`

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/survivors/` (`index.ts`, `types.ts`, `README.md`, componentes, utilitários de layout anti-sobreposição, loader GLB/GLTF com fallback procedural, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,camera,navigation}/`, `packages/engine/`, `apps/server/`, `package.json`, `package-lock.json`, `Dockerfile`, `compose.yaml`, `.github/`.

## 4. Requisitos Detalhados

Desenvolver o sistema de miniaturas tridimensionais dos personagens controláveis em React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7):

- **Exports obrigatórios em `index.ts`**: `SurvivorMiniature`, `SurvivorGroup` (ou componente de agrupamento por zona), utilitário puro de distribuição anti-sobreposição na zona e contratos TypeScript necessários.
- **Visual e estrutura**:
  - Miniaturas tridimensionais com bases circulares apoiadas em `Y = 0`, cores configuráveis por jogador, orientação, escala e sombras (`castShadow` / `receiveShadow`).
  - Priorizar carregamento de modelos `GLB`/`GLTF` quando `modelUrl` for fornecido, com fallback automático para miniaturas procedurais originais parametrizáveis (geometria/materiais reutilizáveis e com `dispose()`).
  - Separar estritamente a definição visual do modelo (`SurvivorModelSpec`) dos dados de estado do personagem vindos do domínio (`SurvivorVisualState`).
- **Indicadores e estados visuais**:
  - Seleção visual e indicador de personagem ativo no turno.
  - Identificação (nome/sigla legível sem poluir a mesa).
  - Indicador de vida, indicador de ações restantes e estado de dano / derrotado.
- **Animações puramente visuais** (acionadas por props/eventos confirmados pelo domínio, compatíveis com `frameloop="demand"`):
  - Deslocamento suave entre posições confirmadas.
  - Interação, ataque e recebimento de dano.
- **Aglomeração na mesma zona (`C02`)**:
  - Função pura determinística (`computeZoneSlotOffsets(count, zoneBounds, baseRadius)`) que distribui múltiplas miniaturas dentro da mesma zona sem sobreposição visual e retorna também resumo de aglomeração quando o limite visual é atingido.
- **Não implementar** habilidades, regras de combate ou mutação de estado do domínio.
- **Sem `any`**, sem estado global mutável.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/survivors/tests/survivors.test.ts` cobrindo:
   - Distribuição anti-sobreposição para 1, 2, 4, 6 e 10 entidades na mesma zona (verificando distância mínima entre centros e permanência dentro de `ZoneWorldBounds`).
   - Determinismo de ordem/slot por `entityId` (sem saltos ao re-renderizar).
   - Transição de estados visuais (ativo, selecionado, ferido, sem ações, animações) e fallback quando `modelUrl` é ausente/inválido.
2. Documentar tudo em `apps/web/src/visual/survivors/README.md` (responsabilidade, contratos públicos, dependências, exemplo de uso, eventos, testes, limitações, integração pendente).
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-survivors
   node --test apps/web/src/visual/survivors/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-survivors` usando o MCP `@Git` e deixar a árvore limpa.
