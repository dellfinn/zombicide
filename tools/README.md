# Ferramentas de Geração e Validação 3D (`tools/`)

Índice das ferramentas de pipeline 3D e visual do repositório. **Qualquer novo gerador Blender deve importar o kit compartilhado em `tools/blender-kit/`** em vez de duplicar paleta, materiais ou scripts de comparação.

| Diretório | Papel | Ponto de entrada |
| --- | --- | --- |
| **`tools/blender-kit/`** | **Kit compartilhado obrigatório** (paleta medieval + acentos arcanos, materiais PBR, bevel/normais/UV/AO bake, exportação `.glb` simples ou multi-peça, previews 3/4 + isométrico, comparação quantitativa `compare_visual.py` e estúdio Cycles `render_studio_compare.py`). | [tools/blender-kit/README.md](blender-kit/README.md) |
| `tools/blender-outskirts/` | Casas em ruínas, muros e props dos arredores do tabuleiro (usa shims compatíveis para `tools/blender-kit/`). | `build_houses.py`, `build_walls.py`, `build_poe_walls.py`, `build_props.py` |
| `tools/blender-objectives/` | Modelos 3D de objetivos e cofres (Vaults Amarelo/Violeta, Livro Negro e Farol de Vigília — segue `references/objectives/README.md` e `tools/blender-kit/`). | `build_vaults.py`, `build_special_objectives.py` |
| `tools/blender-interior-walls/` | Paredes internas modulares do tabuleiro (reta, janela, porta, canto, arco). | `build_interior_wall_*.py` |
| `tools/blender-characters/` | Pipeline de personagens, autorig, otimização web e auditoria visual. | `image_to_3d_pipeline.py`, `audit_character.py` |
| `tools/image-generation/` | Central de geração de imagens-base 2D→3D (manifesto dos 49 assets, prompts, caminhos exatos em `references/` e validador). | `README.md`, `manifest.json`, `validate_catalog.py` |
| `tools/floor-pipeline/` | Pipeline de pisos e texturas do tabuleiro. | — |
