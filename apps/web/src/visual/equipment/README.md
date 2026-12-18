# Módulo `visual/equipment/`

Sistema modular de encaixe de equipamentos 3D (`previews/equipamentos/*.glb`) nos ossos do esqueleto (`RightHand`, `LeftHand`, `Chest`, `Spine`, `Hips`, `Head`).

## Regras
- Oculta os nós de apresentação soltos (`Espada`, `Espada_2`, `Cajado`, `Arco`, `Aljava`, `Caveira`) antes de calcular bounds para que armas nunca flutuem ao lado das miniaturas.
- Reaproveita os acessórios nativos do Necromante (`Cajado` → `RightHand`, `Caveira` → `LeftHand`).
- Armaduras rígidas (`armadura-de-couro`, `armadura-de-placas`, `cota-de-malha`) ficam com `visibleWhenEquipped: false` no corpo 3D para evitar clipping e são exibidas na ficha/inventário.
