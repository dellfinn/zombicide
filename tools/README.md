# Ferramentas de Geração e Validação 3D (`tools/`)

Índice das ferramentas de pipeline 3D e visual do repositório. **Qualquer novo gerador Blender deve importar o kit compartilhado em `tools/blender-kit/`** em vez de duplicar paleta, materiais ou scripts de comparação.

| Diretório | Papel | Ponto de entrada |
| --- | --- | --- |
| **`tools/blender-kit/`** | **Kit compartilhado obrigatório** (paleta medieval + acentos arcanos, materiais PBR, bevel/normais/UV/AO bake, exportação `.glb` simples ou multi-peça já com **Draco nível 6 + WebP 85**, previews 3/4 + isométrico, comparação quantitativa `compare_visual.py` e estúdio Cycles `render_studio_compare.py`). | [tools/blender-kit/README.md](blender-kit/README.md) |
| `tools/blender-outskirts/` | Casas em ruínas, muros e props dos arredores do tabuleiro (usa shims compatíveis para `tools/blender-kit/`). | `build_houses.py`, `build_walls.py`, `build_poe_walls.py`, `build_props.py` |
| `tools/blender-objectives/` | Modelos 3D de objetivos e cofres (Vaults Amarelo/Violeta, Livro Negro e Farol de Vigília — segue `references/objectives/README.md` e `tools/blender-kit/`). | `build_vaults.py`, `build_special_objectives.py` |
| `tools/blender-interior-walls/` | Paredes internas modulares do tabuleiro (reta, janela, porta, canto, arco). | `build_interior_wall_*.py` |
| `tools/blender-characters/` | Pipeline de personagens, autorig, otimização web (`3d:optimize` pré-rig e `3d:compress` / `--compress-only` seguro para `SkinnedMesh` e lote `--input-dir --in-place`) e auditoria visual. | `image_to_3d_pipeline.py`, `optimize_for_web.py`, `audit_character.py` |
| `tools/image-generation/` | Central de geração de imagens-base 2D→3D (manifesto dos 49 assets, prompts, caminhos exatos em `references/` e validador). | `README.md`, `manifest.json`, `validate_catalog.py` |
| `tools/floor-pipeline/` | Pipeline de pisos e texturas do tabuleiro. | — |

## Regra de Compressão Segura de `.glb`

- **Malhas estáticas pré-rig (ex.: recém-geradas por IA)**: use `npm run 3d:optimize -- --input <raw.glb> --output <opt.glb> --archetype <id>` (reescala altura, centraliza pivô, limpa malha, aplica `Decimate` e exporta com Draco + WebP).
- **Modelos já rigados (`Armature`/`SkinnedMesh` + animações, como `apps/web/public/models/enemies/`)**: **nunca** aplique `Decimate` ou `export_apply=True` — use `npm run 3d:compress -- --input-dir apps/web/public/models/enemies --in-place` (`--compress-only`), que preserva 100% do esqueleto, pesos de osso, animações, pivô e escala, aplicando apenas Draco nível 6 + WebP 85 + teto de textura. O `optimize_for_web.py` também detecta automaticamente `Armature` na cena e entra em modo seguro para impedir corrupção acidental de rig.
- **Cenário/props já calibrados (`apps/web/public/models/outskirts/`, `apps/web/public/models/interior-walls/`)**: use `npm run 3d:compress -- --input-dir <pasta> --in-place` para comprimir sem alterar pivô, escala ou footprints validados por `npm run validate:outskirts`. Novos exports via `tools/blender-kit/style_kit.py` (`export_glb`) já saem comprimidos com Draco + WebP por padrão.
