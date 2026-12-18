# TASK_VISUAL_04_NAVIGATION — Agente 05: Navigation View

- **Branch dedicada**: `feat/visual-navigation`
- **Worktree exclusivo**: `/Volumes/SSD/Projects/zombicide/.worktrees/visual-navigation`
- **Diretório exclusivo**: `apps/web/src/visual/navigation/`
- **Cartões relacionados**: `C02`, `C06` (`docs/casos.md`)

## 1. Contexto e Regras Obrigatórias

Leia antes de codar:
- `AGENTS.md`
- `p1.md` (Master Prompt Gráfico)
- `apps/web/README.md`
- `packages/engine/navigation/index.ts` e `packages/engine/navigation/types.ts`
- `packages/engine/view/index.ts` e `packages/engine/view/types.ts` (`BoardViewModel`, `ZoneViewModel`, `DoorBadgeView`, `explainCommandRejection`)

**Não crie outro motor de navegação.** Consuma diretamente os contratos de `packages/engine/navigation/` e `packages/engine/view/`.

### MCPs e Ambiente Local
- **Git (`@Git`)**: use sempre o MCP `@Git` com `repo_path="/Volumes/SSD/Projects/zombicide/.worktrees/visual-navigation"`. Faça commits pequenos em Conventional Commits nessa branch. Não faça `force push` nem merge na `main`.
- **Node/npm**: prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Playwright (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) com `--caps=vision`. Caso abra o navegador com `npm run dev` ativo para inspeção visual/screenshots, abra uma aba própria (`browser_tabs`) para não colidir com outros agentes paralelos.
- **Testes**: `apps/web/package.json` não possui script `test` (não o edite). Use `node --test` (Node 26 executa `.ts` nativamente) e `npm run build -w @vigilia/web`.

## 2. Contrato Compartilhado 3D (Idêntico entre os 4 Agentes)

- **Eixos**: plano horizontal `XZ`, altura em `+Y`.
- **Camadas Y**:
  - Peças do tabuleiro (Agente 01): topo exatamente em `Y = 0`, espessura em `Y ∈ [-DEFAULT_TILE_THICKNESS, 0]`.
  - Overlays de navegação (este módulo): `Y ∈ [0.02, 0.06]` (acima do tabuleiro, sem z-fighting, sem ocultar a base das miniaturas).
  - Base das miniaturas (Agente 03): apoiada em `Y = 0`.
- **Escala**: `DEFAULT_TILE_SIZE = 5` unidades Three.js por peça quadrada. Origem `(0, 0, 0)` no centro geométrico do tabuleiro.
- **Rotação**: `QuarterTurn = 0 | 90 | 180 | 270` graus horários olhando de `+Y` para baixo. Conversão para Three.js: `rotationY = -(rotation * Math.PI) / 180`.
- **Tipos de fronteira**:
  - `WorldVec3 = readonly [number, number, number]`
  - `ZoneWorldBounds = { zoneId: string; tileId: string; center: WorldVec3; width: number; depth: number; polygon?: readonly WorldVec3[] }`

## 3. Propriedade Exclusiva de Arquivos

- **Permitido criar/editar**: exclusivamente arquivos dentro de `apps/web/src/visual/navigation/` (`index.ts`, `types.ts`, `README.md`, componentes 3D, mapeadores de coordenadas, emissor de intenções, fixtures e `tests/*.test.ts`).
- **Proibido editar**: `apps/web/src/main.tsx`, `apps/web/src/style.css`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/package.json`, `apps/web/src/visual/{board,camera,survivors}/`, `packages/engine/`, `apps/server/`, `package.json`, `package-lock.json`, `Dockerfile`, `compose.yaml`, `.github/`.

## 4. Requisitos Detalhados

Desenvolver a camada visual e interativa de navegação em React Three Fiber (`three` 0.180, `@react-three/fiber` 9.4, `@react-three/drei` 10.7):

- **Representação visual e interação**:
  - Representação visual de zonas e polígonos de seleção em `Y ∈ [0.02, 0.06]`.
  - Raycasting / hover / seleção de entidade / seleção de destino (respeitando filtro de drag da câmera para não selecionar durante pan).
  - Destaque de zonas acessíveis, destaque de obstáculos/portas fechadas, visualização de caminho (`PathResult`), indicador de custo de deslocamento, visualização de alcance e indicação de linha de visão (`LineOfSightResult`).
  - Feedback visual e textual para movimento recusado (reutilizando `explainCommandRejection` de `packages/engine/view/`).
  - Interpolação visual de deslocamento apenas entre posições confirmadas pelo servidor/domínio.
- **Convenções visuais configuráveis + acessibilidade**:
  - Tema configurável com padrão: verde (destino permitido), vermelho (bloqueio/alvo), amarelo (interação/porta), azul (seleção), branco (inspeção/hover).
  - Símbolos/padrões adicionais de acessibilidade (não depender apenas de cor).
- **Separação explícita de sistemas de coordenadas** (tipos e conversores puros):
  - Coordenadas do domínio (`ZoneId`, `col/row`).
  - Coordenadas da textura (`UV [0..1]`).
  - Coordenadas do mundo Three.js (`WorldVec3`).
  - Coordenadas do ponteiro (`NDC / screen`).
- **Intenções multiplayer (sem mutação definitiva local)**:
  - Criar adaptador/interface tipada (`NavigationIntent`, `NavigationIntentEmitter`) que emite intenções de movimentação (`move`) e abertura de porta (`open_door`) para o adaptador multiplayer.
  - Nunca alterar a posição definitiva da entidade antes da confirmação do servidor.
- **Sem `any`**, sem estado global mutável, com `dispose()` de geometrias/materiais e suporte a `frameloop="demand"`.

## 5. Critérios de Aceite e Verificação

1. Criar testes unitários puros em `apps/web/src/visual/navigation/tests/navigation-view.test.ts` cobrindo:
   - Conversão entre coordenadas de domínio, textura (UV), mundo 3D (`WorldVec3`) e ponteiro.
   - Mapeamento de `BoardViewModel` / `PathResult` / `LineOfSightResult` para estados visuais e símbolos acessíveis.
   - Emissão de `NavigationIntent` (`move` / `open_door`) sem alterar estado definitivo local.
   - Recusa de movimento (ex.: porta fechada / custo insuficiente) produzindo feedback acessível com `explainCommandRejection`.
2. Documentar tudo em `apps/web/src/visual/navigation/README.md` (responsabilidade, contratos públicos, dependências, exemplo de uso, eventos consumidos/produzidos, testes, limitações, integração pendente).
3. Executar e reportar saída real:
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   cd /Volumes/SSD/Projects/zombicide/.worktrees/visual-navigation
   node --test apps/web/src/visual/navigation/tests/*.test.ts
   npm run build -w @vigilia/web
   ```
4. Commitar na branch `feat/visual-navigation` usando o MCP `@Git` e deixar a árvore limpa.
