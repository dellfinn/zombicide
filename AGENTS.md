# Contexto mínimo

- Selecione o ID em docs/casos.md. Leia só sua linha e o README do módulo afetado.
- Cena e interação em apps/web. Transporte em apps/server. Regras puras em packages/engine.
- Altere primeiro o teste da regra. Preserve totais de peças, isolamento de salas e revisão monotônica.
- Atualize o contrato no README local quando mudar. Evite duplicar regras em prompts.
- Rode npm test e npm run build. Para mudanças visuais rode Playwright com npm run dev ativo.
- Ignore dist, node_modules e lockfile ao buscar contexto.
- Antes de alterar ou avaliar o tabuleiro, leia references/map/README.md e abra as imagens correspondentes. Compare a renderização com os originais. Não invente elementos nem complete áreas sem referência.
- Para qualquer modelagem 3D no Blender (outskirts, objetivos, cofres, paredes ou props), importe sempre o kit compartilhado em `tools/blender-kit/` (`style_kit.py`, `compare_visual.py`, `render_studio_compare.py` — veja `tools/blender-kit/README.md`) para preservar a mesma paleta, escala (`TILE_SIZE = 5.0`), bake de AO e comparação visual. Para objetivos e marcadores de missão, consulte `references/objectives/README.md` (meta de fidelidade ≥ 90% nos selos SVG/piso).
