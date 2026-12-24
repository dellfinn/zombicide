# Benchmarks de Performance e Prevenção de Regressões

Este documento define o fluxo padrão de benchmarks determinísticos do **Vigília de Cinzas** para garantir que nenhuma alteração no motor (`packages/engine`), servidor (`apps/server`) ou cena 3D/HUD (`apps/web`) introduza regressões de performance, stutters em ações de gameplay ou violações de invariantes.

## Comandos oficiais

No macOS, prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.

- **Motor completo (Camada 1 — ~0,5 s, sem browser):**
  ```bash
  npm run bench:engine
  npm run bench:engine:test
  ```
- **Browser 3D WebGPU sequencial (Camada 2 — ~1,1 min, requer `npm run dev` ativo em `localhost:5173`):**
  ```bash
  npm run bench:3d
  ```
- **Browser 3D com VSync real do monitor:**
  ```bash
  npm run bench:3d:vsync
  ```
- **Suíte completa (Camada 1 + testes + Camada 2):**
  ```bash
  npm run bench:all
  ```

## Quando rodar cada camada

| Tipo de alteração | O que rodar obrigatoriamente |
| :--- | :--- |
| Regras, combate, movimento, spawn, inventário ou missões (`packages/engine`) | `npm run bench:engine` e `npm run bench:engine:test` |
| Cena 3D, shaders, modelos GLB, iluminação, câmera, pós-processamento ou HUD (`apps/web`) | `npm run bench:3d` (com `npm run dev` ativo) + pipeline de vídeo antes/depois quando houver mudança visual |
| Alterações transversais ou releases | `npm run bench:all` |

## Baseline atual (Referência: Apple Mac mini M4 · Chrome WebGPU · `1440×813`, `dpr=1`)

Baseline medido após o commit `79c525d` (pool pré-aquecido de zumbis GLTF, pré-decodificação de cartas, remoção de `backdrop-filter` sobre WebGPU e correção de conservação de artefatos de cofre).

### Camada 1 — Motor Determinístico (Missões 0 a 10)
- **Tempo total (11 missões, 999 comandos):** `~544 ms`
- **Comandos rejeitados:** `0`
- **Invariantes (`poolValid`, `zombieDeckValid`, `inventoryValid`):** `11/11 OK`
- **Latência média / pico do motor:** `zombie_phase_with_spawn` `~1,73 ms` (máx. `< 6 ms`), `open_door` `~0,10 ms`, demais ações `< 0,9 ms` no pico.

### Camada 2 — Browser 3D WebGPU Sequencial (Sem VSync)
- **Backend:** `webgpu` em todas as 11 missões, `3` PointLights.
- **Estado estável (`M2`–`M10` aquecidas):**
  - FPS médio: `102–150 FPS` (`M9` com 11 zumbis simultâneos em `~102 FPS`, `M7` em `~150 FPS`).
  - `p50` por frame: `5,0–7,2 ms` (dentro do orçamento de `8,33 ms` para 120 FPS).
  - `p95` por frame: `13,7–23,9 ms`.
- **Latência visual por ação de gameplay:**
  - `search`: média `~9,1 ms` / `p95 ~18,4 ms` (`0` frames `> 50 ms`).
  - `zombie_phase_spawn`: média `~11,8 ms` / `p95 ~63,7 ms`.
  - `open_door_with_spawn`: média `~8,7 ms` / `p95 ~42,5 ms`.
  - `move` / `end_turn` / `open_door`: média `~8,4–8,6 ms`.

> **Nota sobre cold start do Vite em `M0`:** logo após editar arquivos com `npm run dev` rodando, a primeira missão aberta (`M0`) pode registrar um pico pontual de recompilação de módulos/pipeline. Se `M0` apresentar anomalia isolada na primeira execução pós-edição, reexecute `npm run bench:3d` uma segunda vez para comparar em estado aquecido.

## Critérios de alerta de regressão

Considere que houve regressão e investigue antes de commitar se qualquer item abaixo ocorrer:
1. **Motor:** qualquer missão reportar `invariantes !== OK` ou `rejeitados > 0`, ou o tempo total das 11 missões ultrapassar `1000 ms`.
2. **FPS / Frame-time 3D (missões aquecidas `M1`–`M10`):** queda superior a `15%` no FPS médio em relação ao baseline, `p50 > 8,33 ms` fora de `M9`, ou `M9` abaixo de `85 FPS`.
3. **Picos por ação:** média de `search > 15 ms`, média de `zombie_phase_spawn > 20 ms` ou aumento súbito de frames `> 50 ms`.
4. **Orçamento de cena:** `PointLights > 3` ou crescimento não explicado de `draws` / `heapMB`.

## Boas práticas para manter o orçamento de 120 FPS

- **Não usar `backdrop-filter: blur(...)`** em modais ou painéis de HUD sobrepostos ao canvas WebGPU ao vivo (causa readback pesado no compositor Chromium/Metal).
- **Preservar o pool de zumbis (`apps/web/src/visual/enemies/enemyModelPool.ts`)**: evitar `SkeletonUtils.clone` e travessia de `Box3` no momento do spawn.
- **Evitar trabalho síncrono em `.map()` de render do `GameBoardCanvas.tsx`**: manter cálculos de pathfinding/labels em `useMemo` e componentes de miniatura/modal envolvidos em `memo`.
- **Respeitar o `GameSettings`** (`fpsLimit`, `maxDpr`, `adaptiveDpr`, `enableAO`, `enableBloom`, `enableFilmGrain`, `shadowsEnabled`, `antialias`, `showFpsCounter`) ao adicionar novos efeitos 3D ou pós-processamento.
