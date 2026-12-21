# Contexto mínimo

- Selecione o ID em docs/casos.md. Leia só sua linha e o README do módulo afetado.
- Cena e interação em apps/web. Transporte em apps/server. Regras puras em packages/engine.
- Altere primeiro o teste da regra. Preserve totais de peças, isolamento de salas e revisão monotônica.
- Atualize o contrato no README local quando mudar. Evite duplicar regras em prompts.
- Rode npm test e npm run build. Para mudanças visuais rode Playwright com npm run dev ativo.
- **Qualidade de código obrigatória (`Oxlint` + `Oxfmt` + `tsrs`)**: antes de concluir qualquer alteração em TS/JS/TSX/JSX, rode `npx oxlint --fix <arquivos>` e `npx oxfmt <arquivos>` (ou `npm run lint:fix && npm run format`) e valide com `npx oxlint --deny-warnings --format=agent <arquivos>` (e `npm run check` para checagem global), garantindo **zero erros e zero warnings** no código criado ou modificado (incluindo regras _type-aware_, `typeCheck` via `tsrs`, React Compiler, `@react-three/no-new-in-loop`/`no-clone-in-loop` em `apps/web` e pureza de imports/globals em `packages/engine`).
- Ignore dist, node_modules e lockfile ao buscar contexto.
- Antes de alterar ou avaliar o tabuleiro, leia references/map/README.md e abra as imagens correspondentes. Compare a renderização com os originais. Não invente elementos nem complete áreas sem referência.
- Para qualquer modelagem 3D no Blender (outskirts, objetivos, cofres, paredes ou props), importe sempre o kit compartilhado em `tools/blender-kit/` (`style_kit.py`, `compare_visual.py`, `render_studio_compare.py` — veja `tools/blender-kit/README.md`) para preservar a mesma paleta, escala (`TILE_SIZE = 5.0`), bake de AO e comparação visual. Para objetivos e marcadores de missão, consulte `references/objectives/README.md` (meta de fidelidade ≥ 90% nos selos SVG/piso).
- Para validar trabalho no Blender e `.glb` exportados: use o MCP do Blender na cena ao vivo (`blender_get_scene_info`, `blender_viewport_snapshot`, `blender_frame_camera`, `blender_setup_lighting`, `blender_execute_python`); use `tools/blender-characters/compare_character.py` para personagens e animações (`turnaround` de 4–5 painéis e `anim-sheet` com detecção de artefatos); e valide pós-exportação no **Debug Studio 3D** (`apps/web/src/visual/studio/`), com testes estruturais em `tools/blender-*/tests/` e QA visual via Playwright (`tests/visual-equipment-qa.spec.ts` → `previews/qa-visual/`).
- **Diagnóstico ao vivo (Flight Recorder em dev)**: com `npm run dev` ativo, o cliente grava automaticamente todos os cliques no tabuleiro (zonas, objetivos, criptas, portas, inimigos, HUD), transições de modo (`inspect`/`move`/`attack`/`door`/`skill`), comandos disparados, rejeições e snapshots em `.debug/session.jsonl` (também acessível via `GET /__debug/events?limit=50`) e expõe `window.__ZOMBICIDE_DEBUG__` (`getState()`, `getRecentEvents()`, `snapshot()`, `copyReport()`, `clear()`; atalhos `Alt+Shift+D` para snapshot + copiar relatório e `Alt+Shift+L` para limpar). **Sempre leia primeiro as últimas linhas de `.debug/session.jsonl` ao investigar bugs de gameplay, clique, movimento ou regras antes de pedir vídeo ou especular a causa raiz.**
- **Fluxo Git e trabalho paralelo**: preserve alterações locais não relacionadas, nunca use `git reset --hard` nem force push e não faça merge automático na `main` sem pedido explícito. Em trabalho paralelo, use um `git worktree` dedicado com branch própria (`feat/...`) por frente — nunca faça `git checkout` simultaneamente na mesma árvore — e faça commits pequenos em Conventional Commits.
- **Ambiente local e testes**: no macOS, prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`. Se `npm test` (`tsx`) falhar com `listen EPERM` no sandbox, valide diretamente com `node --test <arquivos.test.ts>` (e `deno test --no-config --allow-read --allow-write --allow-env` para o motor).
- **Playwright em segundo plano (sem roubar foco no macOS)**: em execução paralela, cada agente deve abrir sua própria aba (`browser_tabs`). Para subir o Chrome headless via CDP na porta `9222`:
  ```bash
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    --headless=new --use-gl=angle --use-angle=metal \
    --window-size=1440,900 --remote-debugging-port=9222 \
    --user-data-dir=/tmp/chrome-playwright-mcp
  ```
