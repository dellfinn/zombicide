# Prompt mestre para agentes de desenvolvimento

Documento de referência operacional para [dellfinn/zombicide](https://github.com/dellfinn/zombicide) (branch principal `main`). Para abrir novas threads rapidamente, use o prompt curto em [docs/THREAD_PROMPT.md](THREAD_PROMPT.md).

## Missão atual

Levar o protótipo cooperativo medieval a uma partida completa entre amigos no navegador, conectando o **motor lógico já implementado** ao **novo frontend 3D modular** e ao **servidor multiplayer autoritativo**.

O marco de produto é: iniciar uma sala em dois navegadores, completar uma rodada, interromper e retomar a partida e alcançar vitória ou derrota com o mesmo resultado nos dois clientes.

## Como trabalhar sem colisões

1. Confira `git status`, branch atual e `origin/main` (use o MCP `@Git` para todas as operações Git locais). Preserve alterações locais, nunca use `git reset --hard` nem `force push`, e não faça merge automático na `main`.
2. Leia `AGENTS.md`, somente a linha correspondente em `docs/casos.md` e o `README.md` do módulo afetado. Ignore `node_modules`, `dist`, `coverage`, `.worktrees` e lockfiles ao buscar contexto.
3. Respeite estritamente o diretório atribuído à tarefa. Não altere arquivos compartilhados (`apps/web/src/main.tsx`, `apps/web/src/Board.tsx`, `apps/web/src/Mission.tsx`, `apps/web/src/style.css`, `apps/web/package.json`, `packages/engine/`, `apps/server/`, `package.json` raiz) fora do escopo autorizado.
4. Para trabalho paralelo, utilize `git worktree` dedicado por branch (`feat/...`) — nunca dê `git checkout` simultaneamente na mesma árvore de trabalho.
5. Escreva testes de regressão para cada comportamento/bug corrigido, faça commits pequenos em Conventional Commits e valide build + testes antes de concluir.

## Estado real do repositório (auditado na `main`)

### Já implementado e testado (49 testes no motor e persistência)

| Área / Entrega                                                                        | Módulos na `main`                                            | Status                                                   |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------- |
| PR 1 · C06 (Navegação isolada)                                                        | `packages/engine/navigation/`                                | ✅ Implementado e testado                                |
| Entrega A · C05/C06 (Integração navegação no motor)                                   | `packages/engine/engine.ts`                                  | ✅ Implementado e testado                                |
| Entrega C · C01/C02 (Montador modular de peças, 4 rotações e conectores)              | `packages/engine/board/`                                     | ✅ Motor pronto (falta renderizador 3D)                  |
| Entrega D · C02/C03 (Seletores ViewModel de mesa, aglomeração, ficha e recusas PT-BR) | `packages/engine/view/`                                      | ✅ Motor pronto (falta cena 3D e HUD)                    |
| Entrega E · C03/C04 (Personagens, vida, XP, habilidades, baralho e início único)      | `packages/engine/characters/`, `turns/`, `inventory/`        | ✅ Motor pronto                                          |
| Entrega F · C05/C07 (Fases, turnos, busca, equipar, trocar, descartar)                | `packages/engine/turns/`, `inventory/`                       | ✅ Motor pronto (falta integração Web/Server)            |
| Entrega G · C08 (Combate determinístico)                                              | `packages/engine/combat/`                                    | ✅ Motor pronto (falta integração Web/Server)            |
| Entrega H · C09/C10 (Ativação de horda e reforços/estoque por tipo)                   | `packages/engine/enemies/`, `spawning/`                      | ✅ Motor pronto (falta integração Web/Server)            |
| Entrega I · C11 (Encerramento de missão e farol)                                      | `packages/engine/missions/`                                  | ✅ Motor pronto (falta integração Web/Server)            |
| Entrega J · C12 (Snapshots versionados e adaptador de persistência em arquivo)        | `packages/engine/persistence/`, `apps/server/persistence.ts` | ✅ Motor + adaptador prontos (falta ligar no Socket.IO)  |
| Entrega K · C13 (Cenários 1–3, escolta, faróis e pressão)                             | `packages/engine/missions/`, `characters/`                   | ✅ Motor pronto                                          |
| Entrega L · C14 (Massa sintética 71 peças / 125 cartas + spec Playwright)             | `packages/engine/benchmark/`, `tests/benchmark-c14.spec.ts`  | ✅ Gerador e spec prontos (falta medição real integrada) |

### O que ainda precisa ser feito (fila ativa)

| Frente / Entrega                                | Escopo pendente                                                                                                                                                                     | Evidência de aceite                                                                                                                  |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **Frente Visual 3D (C01–C03, C06 visual)**      | Implementar módulos independentes em `apps/web/src/visual/{board,camera,survivors,navigation}/` seguindo `p1.md` e o Contrato Compartilhado 3D, depois integrar em `apps/web/src/`. | Build limpo (`npm run build -w @vigilia/web`), testes unitários por módulo e validação visual via Playwright.                        |
| **Entrega B · C05 (Multiplayer / Lobby)**       | Evoluir `apps/server/server.ts` e `apps/web/src/useRoom.ts` com código de sala, assentos persistentes independentes de `socket.id`, escolha de cenário, prontidão e início único.   | Duas abas sincronizam rodada e jogador ativo; terceira aba em outra sala fica isolada; comando fora de turno não altera revisão.     |
| **Integração Motor ↔ Servidor ↔ Web (C07–C12)** | Ligar `turns`, `inventory`, `combat`, `enemies`, `spawning`, `missions` e `apps/server/persistence.ts` ao transporte Socket.IO e aos comandos vindos do frontend.                   | Partida completa jogável em dois navegadores com reconexão, persistência após reinício do servidor e encerramento (vitória/derrota). |
| **Auditoria de conteúdo e arte**                | Auditar `docs/cartas.csv`, `docs/entradas.csv`, `docs/galeria.csv` (preservando `E01–E71` e `Z01–Z54` e investigando divergência de `Z47`) e cenários 5–10.                         | Relatório de cobertura e testes individuais por cenário sem inventar elementos ausentes.                                             |
| **Validação C14 e publicação**                  | Executar `tests/benchmark-c14.spec.ts` com `npm run dev` ativo registrando FPS, memória e resolução; validar Docker/Compose, segurança de payloads e CI remota.                     | Métricas reais anexadas em `c14-metrics.json` e checklist de liberação verde.                                                        |

## Contrato da integração (regras invariantes)

- **Servidor autoritativo**: o frontend envia apenas intenções com identificador único de comando e revisão esperada; nunca calcula combate, sorteio ou regras definitivas no cliente.
- **Domínio puro**: `packages/engine/` não depende de DOM, React, Three.js ou Socket.IO. Novos módulos visuais devem consumir contratos já existentes (`packages/engine/board`, `packages/engine/view`, `packages/engine/navigation`) em vez de duplicá-los.
- **Unicidade de recursos**: preservar totais exatos de cartas (pilha + mãos + equipados + descarte) e de miniaturas (campo + reserva por tipo) em toda transição.
- **Referências visuais**: o repositório mantém referências em `references/map/`, `references/characters/`, `references/outskirts/` e `references/objectives/`. Antes de alterar ou avaliar tabuleiro, personagens, arredores ou objetivos, leia o `README.md` correspondente e abra as imagens reais. Para selos/marcadores em SVG no piso, manter fidelidade visual mínima de **90%** em relação às referências; para modelos 3D no Blender, priorizar silhueta, paleta e leitura isométrica fiéis. Não inventar partes ausentes nem copiar assets externos sem autorização.

## MCPs e ambiente local de validação

- **Git**: usar sempre o MCP `@Git` para status, diff, log, branch, stage e commit.
- **Node / npm**: disponíveis em `/opt/homebrew/bin` (Node 26+). Sempre prefixar comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- **Build**: rodar `npm run build` (ou `npm run build -w @vigilia/web` na frente visual).
- **Testes no sandbox**: `node --test <arquivos.test.ts>` (suporte nativo a TypeScript no Node 26) e `deno test --no-config --allow-read --allow-write --allow-env` funcionam diretamente. Nota: `npm test` usa `tsx`, que pode falhar com `listen EPERM` dentro do sandbox do macOS; valide sempre com `node --test` (e `deno test` para o motor) e reporte o comando exato executado.
- **Pipeline Blender compartilhado (`tools/blender-kit/`)**: todo script de geração 3D em `tools/blender-*` deve importar `tools/blender-kit/style_kit.py` (paleta medieval unificada, materiais PBR, bevel, weighted normals, UV/AO bake, `export_glb`/`export_glb_objects`, `render_and_compare`) e validar visualmente com `tools/blender-kit/compare_visual.py` e `render_studio_compare.py` (veja `tools/blender-kit/README.md` e `tools/README.md`).
- **Playwright MCP (`@Playwright`)**: conectado via CDP (`127.0.0.1:9222`) em modo headless (`--headless=new --use-gl=angle --use-angle=metal`, sem roubar foco no macOS) com `--caps=vision` habilitado para abrir `http://localhost:5173`, inspecionar console/rede, clicar em Canvas e capturar screenshots. Em execução paralela, cada agente deve abrir e usar sua própria aba (`browser_tabs`) para não sobrescrever a navegação de outros agentes.
- **Referência do manual**: [Zombicide: Black Plague (PT-BR)](https://tablegames.com.br/wp-content/uploads/2017/10/zombicide_black_plague_manual_table_games.pdf) — usar apenas como índice de conferência; mecânicas próprias do protótipo (como o cenário do farol) são decisões do projeto.

## Checklist de liberação (produção)

- [ ] Partida em dois navegadores independentes (reconexão, abandono, sala cheia, comando fora de ordem, isolamento de sala).
- [ ] Salvar em decisão pendente, reiniciar servidor, retomar e obter resultado idêntico.
- [ ] Servidor não vaza baralho futuro, segredos ou dados de outras salas; validação de payloads e erros tratados.
- [ ] `docker compose config`, `docker compose up --build --wait`, `curl -fsS http://localhost:3030/health` e `BASE_URL=http://localhost:3030 npx playwright test`.
- [ ] CI verde no commit remoto e registro de limitações conhecidas.

## Resposta final esperada do agente

Informe cartão/task, branch, commit, arquivos criados/modificados, contratos públicos exportados, comandos e resultados reais de build/testes, screenshots (quando visual), limitações e pendências de integração. Não apresente demonstração visual como partida completa nem teste local como CI remota aprovada.
