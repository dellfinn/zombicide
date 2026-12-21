# Benchmark Tier C — Antes vs. Depois (`GameTable3D` + Engine + FPS/RAM/WebGL)

Relatório consolidado da refatoração em 6 camadas de `apps/web/src/GameTable3D.tsx`, incluindo métricas de **re-renders React**, **FPS e frame-time (p50/p95/p99/jank)**, **consumo de RAM (JS Heap no browser e RSS/Heap no Node)** e **recursos WebGL**.

## 1. Estrutura & Modularidade (`GameTable3D.tsx`)

| Métrica                                        | Antes (`4e63fc3`) |             Depois (`31e4bbe`) |       Variação |
| ---------------------------------------------- | ----------------: | -----------------------------: | -------------: |
| Linhas em `apps/web/src/GameTable3D.tsx`       |             1.988 |                            161 |     **−91,9%** |
| Módulos dedicados em `apps/web/src/gameTable/` |                 0 | 9 arquivos + 5 suítes de teste |   +14 arquivos |
| Testes unitários (`node --test`)               |                13 |                             30 | **+17 testes** |

## 2. Re-renders React por Tela e Subárvore

Fonte: `benchmarks/tier-c-baseline.json` (antes) vs. `benchmarks/tier-c-after.json` (depois), coletado via `window.__vigiliaPerf`.

| Cenário / Subárvore                                        | Antes |  Depois |           Variação |
| ---------------------------------------------------------- | ----: | ------: | -----------------: |
| `home_initial` · `HomeScreen`                              |     1 |       1 |                 0% |
| `solo_setup` · `SinglePlayerSetup`                         |     2 |       1 |         **−50,0%** |
| `table3d_mount` · `GameTable3D`                            |     4 |       4 |                 0% |
| `table3d_mount` · `GameTableHudTree`                       |     4 |       4 |                 0% |
| `table3d_mount` · `GameBoardCanvasTree`                    |     2 |       2 |                 0% |
| **HUD-only (Ficha + Log + Áudio)** · `GameTable3D`         | **9** |   **0** |          **−100%** |
| **HUD-only (Ficha + Log + Áudio)** · `GameBoardCanvasTree` | **8** | **0–1** | **−87,5% a −100%** |
| **HUD-only (Ficha + Log + Áudio)** · `GameTableHudTree`    | **8** |   **5** |         **−37,5%** |
| `table3d_gameplay_round_3_turns` · `GameTable3D`           |     7 |       7 |                 0% |
| `table3d_gameplay_round_3_turns` · `GameTableHudTree`      |     4 |       4 |                 0% |
| `table3d_gameplay_round_3_turns` · `GameBoardCanvasTree`   |     4 |       4 |                 0% |

## 3. FPS, Frame-Time e Estabilidade (Browser Runtime)

> **Nota técnica sobre `frameloop="demand"`:** o `<Canvas>` da mesa 3D usa renderização sob demanda (R3F `frameloop="demand"`), economizando GPU/bateria em repouso. Por isso, o benchmark mede FPS e frame-time durante **cargas ativas** (pan/zoom contínuo da câmera, rajada de interações de HUD e resolução de 3 turnos com fase zumbi).

| Cenário ativo                 | FPS efetivo | Frame-time p50 | Frame-time p95 | Frame-time max | Jank > 16,7ms | Jank > 50ms |
| ----------------------------- | ----------: | -------------: | -------------: | -------------: | ------------: | ----------: |
| `camera_active_pan_zoom_2s`   |   **54,37** |        16,7 ms |        33,3 ms |        33,4 ms |            23 |       **0** |
| `hud_only_interactions_1_4s`  |   **48,21** |        16,7 ms |        33,4 ms |        33,4 ms |            35 |       **0** |
| `gameplay_round_3_turns_1_8s` |   **40,80** |        16,7 ms |        33,4 ms |       233,3 ms |            41 |       **1** |

_Insight acionável:_ o único spike acima de 50 ms (`233,3 ms`) ocorreu durante o primeiro spawn de zumbis na rodada zumbi, coincidindo com a compilação de +23 shader programs WebGL (`61 → 84`).

### 3.1 Resultado após Pré-compilação de Shaders + Pool Fixo de `PointLight` (`EventEffectsLayer` + `BoardShaderWarmup`)

Fonte: `benchmarks/tier-c-after.json` (antes) vs. `benchmarks/tier-c-after-shader-warmup.json` (depois).

- **Pool persistente de `PointLight` (`EventEffectsLayer`):** mantém `EVENT_LIGHT_POOL_SIZE = 2` luzes sempre montadas com `intensity = 0`, impedindo alteração de `NUM_POINT_LIGHTS` na cena durante ondas/combates (`pointLightsAfterHud = 20` → `pointLightsAfterRound = 20`, variação `0`).
- **Warm-up de shaders no carregamento (`BoardShaderWarmup` + `warmupBoardShaders`):** pré-compila materiais procedurais de inimigos, shaders de trilha/partículas VFX e os **12 modelos GLB** do `ENEMY_MANIFEST` + animações contra a cena e câmera reais (`durationMs = 1043,5 ms` em background após o mount).

| Métrica no primeiro spawn (`gameplay_round_3_turns_1_8s`) |   Antes (`e0de0d0`) | Depois (Warm-up + Pool) |   Variação |
| --------------------------------------------------------- | ------------------: | ----------------------: | ---------: |
| Novos shader programs WebGL compilados na rodada          | **+23** (`61 → 84`) |      **+1** (`72 → 73`) | **−95,7%** |
| Pior frame (`p99` / `max`)                                |        **233,3 ms** |             **66,7 ms** | **−71,4%** |
| Frame-time médio                                          |            24,51 ms |            **23,48 ms** |      −4,2% |
| FPS efetivo na rodada                                     |           40,80 FPS |           **42,58 FPS** |  **+4,4%** |
| `PointLight`s na cena (HUD → Pós-rodada)                  |   Dinâmico (+1/cue) | **20 → 20** (constante) |      **0** |
| JS Heap pós-rodada (após GC)                              |           147,48 MB |               169,80 MB |    Estável |

## 4. Consumo de RAM (JS Heap) e Recursos WebGL (Browser)

| Ponto de medição                  | JS Heap usado | JS Heap total | WebGL Geometries | WebGL Textures | WebGL Programs |
| --------------------------------- | ------------: | ------------: | ---------------: | -------------: | -------------: |
| `home_initial`                    |      39,01 MB |      44,65 MB |                — |              — |              — |
| `table3d_mount`                   |     192,06 MB |     233,33 MB |              428 |            228 |             61 |
| `after_hud_interactions`          |     213,75 MB |     260,34 MB |              435 |            228 |             61 |
| `after_gameplay_round` (3 turnos) | **147,48 MB** |     243,16 MB |              438 |            232 |             84 |

O JS Heap recuou para **147,48 MB** após a rodada de gameplay (coleta de lixo saudável, sem indício de vazamento de memória nas interações de HUD ou viradas de turno) e as texturas/shaders permaneceram **inalteradas** durante todas as interações de HUD (`228 textures`, `61 programs`).

## 5. Engine — Fases do Jogo e RAM em 20 Rodadas (3 Escalas)

Fonte: `benchmarks/tier-c-engine-baseline.json` vs. `benchmarks/tier-c-engine-after.json`.

| Fase                        | Pequeno (3H · 6Z · 10I) Antes / Depois | Médio (4H · 23Z · 21I) Antes / Depois | Pesado (6H · 55Z · 27I) Antes / Depois |
| --------------------------- | -------------------------------------- | ------------------------------------- | -------------------------------------- |
| `1_setup_bootstrap`         | 1,18 ms / 1,44 ms                      | 1,07 ms / 1,15 ms                     | 1,06 ms / 1,23 ms                      |
| `2_movement_pathfinding`    | 0,02 ms / 0,03 ms                      | 0,02 ms / 0,02 ms                     | 0,02 ms / 0,02 ms                      |
| `3_search_inventory_items`  | ~0,00 ms / ~0,00 ms                    | ~0,00 ms / ~0,00 ms                   | ~0,00 ms / ~0,00 ms                    |
| `4_combat_dice`             | 0,28 ms / 0,33 ms                      | 1,47 ms / 1,59 ms                     | 3,84 ms / 4,40 ms                      |
| `5_zombie_phase_activation` | 0,44 ms / 0,44 ms                      | 2,83 ms / 3,24 ms                     | 6,96 ms / 7,84 ms                      |
| `6_zombie_spawn_step`       | 0,02 ms / 0,03 ms                      | 0,01 ms / 0,02 ms                     | 0,01 ms / 0,02 ms                      |
| `7_full_round_resolution`   | 0,41 ms / 0,46 ms                      | 3,19 ms / 3,55 ms                     | 11,70 ms / 13,87 ms                    |
| `8_board_view_projection`   | 0,02 ms / 0,03 ms                      | 0,02 ms / 0,02 ms                     | 0,02 ms / 0,03 ms                      |

### Estabilidade de RAM na Engine (20 rodadas seguidas)

| Escala                  |      RSS | Heap antes | Heap após 20 rodadas |    Delta |
| ----------------------- | -------: | ---------: | -------------------: | -------: |
| Pequeno (3H · 6Z · 10I) | 62,33 MB |   15,33 MB |             19,57 MB | +4,24 MB |
| Médio (4H · 23Z · 21I)  | 63,40 MB |   20,47 MB |             16,83 MB | −3,64 MB |
| Pesado (6H · 55Z · 27I) | 83,70 MB |   26,41 MB |             18,44 MB | −7,97 MB |

## 6. Como Re-executar no Futuro

```bash
# 1. Benchmark da engine (fases + RAM em 20 rodadas nas 3 escalas)
node scripts/benchmark-game-phases.ts --out benchmarks/engine-latest.json

# 2. Benchmark de browser (re-renders + FPS/frame-time + RAM JS Heap + WebGL)
# Requer Vite rodando na porta 5173 e Chrome headless com CDP na porta 9222
node scripts/benchmark-browser-runtime.mjs --port 5173 --cdp-port 9222 --out benchmarks/browser-latest.json
```
