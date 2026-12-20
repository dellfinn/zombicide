# `tools/blender-kit/` — Kit Compartilhado de Modelagem e Validação 3D

Biblioteca única de paleta, materiais PBR, normais/UVs/AO, exportação `.glb` e comparação visual para **todos** os pipelines Blender do projeto (`blender-outskirts`, `blender-objectives`, `blender-interior-walls`, etc.).

## Módulos
- **`style_kit.py`**:
  - `TILE_SIZE = 5.0` e `MAX_TRIS_BY_CATEGORY` (`house`, `wall`, `prop`, `vault`, `objective`, `beacon`).
  - `PALETTE`: paleta medieval escura unificada + acentos arcanos para objetivos e cofres (`crimson_seal`, `sapphire_key`, `emerald_crown`, `gold_sanctuary`, `violet_vault`, `leather_grimoire`, `parchment_aged`, `gold_trim`, `iron_forged`).
  - `build_shared_materials()`, `get_or_create_material()`, `apply_bevel()`, `polish_mesh_normals()`, `generate_consistent_uvs()`, `bake_and_attach_ao()`.
  - `finalize_and_ground()`, `export_glb()` e `export_glb_objects()` (suporta múltiplos objetos com pivôs preservados, como folhas articuladas `Alcapao_E` / `Alcapao_D` de Vaults).
  - `render_preview()`, `render_preview_iso()` e `render_and_compare()` (aceitam objeto único ou lista de objetos).
- **`compare_visual.py`**:
  - Zero dependências externas além de `ffmpeg` (stdlib puro).
  - Subcomandos `asset` (3 painéis: Referência | 3/4 | Isométrico + JSON de métricas RGB/luma/saturação) e `scene` (2 painéis: Referência | Live/SVG).
- **`render_studio_compare.py`**:
  - Renderização Cycles em estúdio neutro de alto contraste para auditoria visual de bevels, normais e AO.

## Como importar em qualquer script Blender
```python
import os, sys

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
KIT_DIR = os.path.join(REPO_ROOT, "tools", "blender-kit")
if KIT_DIR not in sys.path:
    sys.path.insert(0, KIT_DIR)

from style_kit import (
    PALETTE,
    MAX_TRIS_BY_CATEGORY,
    reset_scene,
    build_shared_materials,
    apply_bevel,
    polish_mesh_normals,
    generate_consistent_uvs,
    bake_and_attach_ao,
    finalize_and_ground,
    export_glb,
    export_glb_objects,
    save_blend,
    render_and_compare,
)
```

## Compatibilidade
`tools/blender-outskirts/style_kit.py`, `compare_visual.py` e `render_studio_compare.py` mantêm shims de re-exportação para `tools/blender-kit/`, garantindo compatibilidade 100% com todos os scripts existentes de `outskirts`.
