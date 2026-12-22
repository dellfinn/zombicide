# TASK_PERF120_01_OUTSKIRTS_INSTANCING — Instancing dos Arredores, Janelas e Luzes Quentes sem Perda Visual

## Contexto

Estamos executando a iniciativa **120 FPS Estáveis na Web sem Perda de Qualidade Gráfica ou Atmosfera** no repositório `/Volumes/SSD/Projects/zombicide`.

**Baseline real medido na Missão 4 (Quest 4 · Famine, 1440×813, dpr=1, Apple M4 / ANGLE Metal):**
- Draw calls reais por frame: **2.549** (pico 2.589), sendo apenas **4** instanced
- Triângulos por frame: **~914.782**
- Trocas de shader (`useProgram`): **~819 / frame**
- Trocas de framebuffer (FBO): **36 / frame**
- Tempo de CPU apenas submetendo draw calls (`cpuDrawSpanMs`): **8,44 ms** (pico 10,9 ms — acima do orçamento de 8,33 ms de 120 FPS)
- `PointLights` ativas: **11** (muitas delas vindas dos braseiros/tochas estáticos de `OutskirtsRing.tsx`)

### Regras Obrigatórias do Projeto
- Leia `AGENTS.md` e `apps/web/README.md` antes de alterar código.
- **Git Worktree dedicado:** crie um worktree separado em `../zombicide-wt-perf120-01` na branch `feat/perf120-01-outskirts-instancing` a partir de `main`. **Nunca** faça `git checkout` na árvore principal nem toque nos arquivos não relacionados em `tools/`.
- **Qualidade visual inegociável:** **0% de perda gráfica ou de atmosfera**. O cenário medieval escuro, névoa de altura nos arredores, brilho quente das janelas com `Bloom` e halos quentes dos braseiros/tochas devem permanecer visualmente fiéis (ou ainda mais limpos).
- **Ferramentas:** use `@Git` para operações Git, `@codebase-memory-mcp` para rastrear símbolos, `@Playwright` em aba própria (`browser_tabs`) para validação visual em `http://localhost:5173`.
- **Qualidade de código:** rode `npx oxlint --fix`, `npx oxfmt`, `npx oxlint --deny-warnings --format=agent` (proibido usar `oxlint-disable` / `eslint-disable` / `@ts-ignore` / `@ts-expect-error`), `npm run build -w @vigilia/web` e `node --test`.
- **Shell no macOS:** prefixe comandos com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Commit final:** commite todas as alterações na sua branch usando Conventional Commits, sem merge automático na `main` e sem force push.

---

## Contrato Compartilhado (5 Agentes Paralelos)

| Agente | Branch | Escopo Exclusivo |
| --- | --- | --- |
| **Agente 1 (esta task)** | `feat/perf120-01-outskirts-instancing` | `OutskirtsRing.tsx`, `outskirtsMaterials.ts`, `OutskirtsWindowGlows.tsx`, `outskirtsInstancing.ts` (novo), `outskirts-instancing.test.ts` (novo) |
| **Agente 2** | `feat/perf120-02-scenery-instancing` | `Scenery.tsx`, `sceneryInstancing.ts` (novo), `scenery-instancing.test.ts` (novo) |
| **Agente 3** | `feat/perf120-03-shadows-post-atmosphere` | `BoardLighting.tsx`, `SceneEnvironmentAndPost.tsx`, `Atmosphere.tsx`, `atmosphereShaders.ts`, `shadowUpdateController.ts` (novo) |
| **Agente 4** | `feat/perf120-04-canvas-lights-loop` | `GameBoardCanvas.tsx`, `ActiveHeroLight.tsx`, `DoorGlowDecals.tsx` (novo) |
| **Agente 5** | `feat/perf120-05-horde-anim-and-benchmark` | `runtimeMetrics.ts`, `renderProfiler.ts`, `GltfEnemyModel.tsx`, `enemyAnimationScheduler.ts` (novo), `tests/perf-120fps-benchmark.spec.ts` (novo) |

- **Proibido editar barrels compartilhados** (`apps/web/src/visual/effects/index.ts`, `board/index.ts`, `enemies/index.ts`). Importe módulos auxiliares por caminho relativo dentro da sua pasta.
- **Props públicas preservadas:** `OutskirtsRing` mantém exatamente `OutskirtsRingProps` (`bounds`, `seed`, `placements`, `exclusionZones`, `reducedMotion`). `OutskirtsWindowGlows` mantém `OutskirtsWindowGlowsProps` (`placements`, `reducedMotion`). `outskirtsMaterials.ts` mantém `OUTSKIRTS_GROUND_Y`, `OUTSKIRTS_MATERIAL_PALETTE`, `getProceduralRoughnessMap`, `applyOutskirtsThemeMaterials`.

---

## Ownership Exclusivo de Arquivos

### Permitido editar / criar
- `apps/web/src/visual/effects/OutskirtsRing.tsx`
- `apps/web/src/visual/effects/outskirtsMaterials.ts`
- `apps/web/src/visual/effects/OutskirtsWindowGlows.tsx`
- `apps/web/src/visual/effects/outskirtsInstancing.ts` (criar)
- `apps/web/src/visual/effects/tests/outskirts-instancing.test.ts` (criar)

### PROIBIDO tocar
- `apps/web/src/gameTable/GameBoardCanvas.tsx` (Agente 4)
- `apps/web/src/visual/effects/Atmosphere.tsx`, `atmosphereShaders.ts`, `SceneEnvironmentAndPost.tsx` (Agente 3)
- `apps/web/src/visual/effects/Scenery.tsx`, `GltfPieceModel.tsx` (Agente 2)
- `apps/web/src/visual/effects/index.ts`, `outskirtsLayout.ts` (compartilhados — apenas leitura)
- `apps/web/src/perf/*`, `apps/web/src/visual/enemies/*` (Agente 5)
- `tools/*` (alterações locais não relacionadas)

---

## Requisitos Detalhados

### 1. Eliminar clonagem por instância e instanciar os modelos dos arredores (`OutskirtsRing.tsx` + `outskirtsInstancing.ts`)
- Hoje `OutskirtsRing.tsx` chama `cloneForPlacement(template)` para cada `OutskirtsPlacement`, fazendo `obj.geometry = geometry.clone()` e `obj.material = material.clone()` — gerando centenas de geometrias duplicadas e draw calls individuais.
- Crie `outskirtsInstancing.ts` com funções puras e testáveis:
  - Agrupar `placements` por `modelUrl`.
  - Para cada template GLB carregado (com `applyOutskirtsThemeMaterials` aplicado **uma única vez** no template em cache, compartilhando geometrias e materiais), extrair todos os sub-meshes (`Mesh`) com sua matriz local acumulada em relação à raiz do template.
  - Construir **um `THREE.InstancedMesh` por `(modelUrl, submeshIndex)`** com a matriz composta `placementWorldMatrix * submeshLocalMatrix`, `castShadow = true`, `receiveShadow = true`, `instanceMatrix.needsUpdate = true` e `matrixAutoUpdate = false` (objetos estáticos).
  - Respeitar `OUTSKIRTS_GROUND_Y`, `position`, `rotationY` e `scale` de cada `OutskirtsPlacement` exatamente como antes.
  - Garantir `dispose()` seguro ao desmontar (descartar apenas os `InstancedMesh` criados, sem descartar geometrias/materiais cacheados que ainda pertençam ao template em `glbCache`, ou controlar refcount corretamente).

### 2. Instanciar `OutskirtsWindowGlows.tsx` em 1 único draw call
- Hoje `OutskirtsWindowGlows.tsx` renderiza um `<mesh>` e um `<meshStandardMaterial>` separado por janela, atualizando cada material em loop no `useFrame`.
- Converta para **um único `THREE.InstancedMesh`** usando uma geometria `PlaneGeometry(1, 1)` compartilhada e um `ShaderMaterial` (ou `MeshBasicMaterial`/`MeshStandardMaterial` com `onBeforeCompile`) usando `InstancedBufferAttribute` (`aPhase`, `aSpeedA`, `aSpeedB`) e um único uniform `uTime` atualizado em `useFrame`.
- Mantenha a textura procedural de janela medieval (`buildWindowGlowTexture`), `toneMapped = false` (para acionar o `Bloom` seletivo), `depthWrite = false`, `polygonOffset`, e o mesmo visual quente de luz de vela/lareira.
- Preserve a função pura exportada `computeHouseWindowGlows` e as constantes `OUTSKIRTS_WINDOW_GLOW_COLOR` / `OUTSKIRTS_WINDOW_GLOW_INTENSITY`.

### 3. Substituir `<pointLight>` estáticas dos arredores por decals luminosos quentes em `InstancedMesh`
- Hoje `OutskirtsRing.tsx` monta vários `<pointLight>` para os braseiros/tochas dos arredores, multiplicando o custo de fragment shader PBR em toda a cena.
- Substitua esses `<pointLight>` por **um único `THREE.InstancedMesh` de halos/decals de luz quente projetados no chão** sob cada posição de `lights = extractOutskirtsLights(placements)` (plano horizontal ligeiramente acima de `OUTSKIRTS_GROUND_Y`, `AdditiveBlending`, `depthWrite = false`, gradiente radial suave cor `#ff9340` / `light.color`, flicker suave animado por `uTime` e `aPhase` no shader, `toneMapped = false` para interação suave com `Bloom`).
- Mantenha os materiais emissivos `Mat_Outskirts_Ember` dos braseiros intactos. Resultado: **0 `PointLights` nos arredores** com o mesmo brilho quente e atmosférico no entorno do tabuleiro.

### 4. Preservar `heightFogShader` com `InstancedMesh` em `outskirtsMaterials.ts`
- **Atenção crítica:** em `outskirtsMaterials.ts`, `installHeightFogShader` usa `(modelMatrix * vec4(transformed, 1.0)).xyz`. Com `InstancedMesh`, o Three.js aplica `instanceMatrix` dentro de `#include <worldpos_vertex>` (variável `worldPosition` já calculada pelo chunk padrão quando `USE_INSTANCING` está ativo).
- Atualize `installHeightFogShader` para considerar `#ifdef USE_INSTANCING` (`modelMatrix * instanceMatrix * vec4(transformed, 1.0)`), garantindo que a névoa de altura (`_groundMist`) funcione perfeitamente nas instâncias!

---

## Verificação e Medição de Performance

1. **Testes unitários:** crie `apps/web/src/visual/effects/tests/outskirts-instancing.test.ts` validando:
   - Agrupamento por `modelUrl` e cálculo exato de matrizes de instância (`position`, `rotationY`, `scale`, `OUTSKIRTS_GROUND_Y`).
   - Redução de draw calls (N placements do mesmo modelo → 1 `InstancedMesh` por submesh).
   - `computeHouseWindowGlows` e contagem de instâncias de decals de luz.
2. **Lint, formatação e build:**
   ```bash
   export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
   npx oxlint --fix apps/web/src/visual/effects/OutskirtsRing.tsx apps/web/src/visual/effects/outskirtsMaterials.ts apps/web/src/visual/effects/OutskirtsWindowGlows.tsx apps/web/src/visual/effects/outskirtsInstancing.ts apps/web/src/visual/effects/tests/outskirts-instancing.test.ts
   npx oxfmt apps/web/src/visual/effects/OutskirtsRing.tsx apps/web/src/visual/effects/outskirtsMaterials.ts apps/web/src/visual/effects/OutskirtsWindowGlows.tsx apps/web/src/visual/effects/outskirtsInstancing.ts apps/web/src/visual/effects/tests/outskirts-instancing.test.ts
   npx oxlint --deny-warnings --format=agent apps/web/src/visual/effects/OutskirtsRing.tsx apps/web/src/visual/effects/outskirtsMaterials.ts apps/web/src/visual/effects/OutskirtsWindowGlows.tsx apps/web/src/visual/effects/outskirtsInstancing.ts apps/web/src/visual/effects/tests/outskirts-instancing.test.ts
   node --test apps/web/src/visual/effects/tests/outskirts-instancing.test.ts apps/web/src/visual/effects/tests/outskirts-layout.test.ts
   npm run build -w @vigilia/web
   ```
3. **Validação visual e telemetria via `@Playwright` (aba própria via `browser_tabs`):**
   - Abra a Missão 4 em `http://localhost:5173`, confirme visualmente que todas as casas, árvores, braseiros, janelas acesas, névoa de altura e halos quentes dos arredores renderizam perfeitamente sem z-fighting nem elementos deslocados.
   - Registre na descrição do commit / relatório final a redução medida de `geometries`, `PointLights` e `drawCalls` reais em relação ao baseline (`2.549` draw calls / `377` geometrias / `11` PointLights).
