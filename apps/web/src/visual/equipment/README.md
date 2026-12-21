# Módulo `visual/equipment/`

Sistema modular de encaixe de equipamentos 3D (`previews/equipamentos/*.glb`) nos ossos do esqueleto (`RightHand`, `LeftHand`, `Chest`, `Spine`, `Hips`, `Head`).

## Contrato Público

- `handModels.ts` resolve os IDs das cartas e do estúdio para modelos antes de calcular os encaixes. Ignora itens sem modelo e conserva o ID original de cada item visível.

- `resolveEquipmentAttachment(characterId, equipmentId, slotIndex?, stance?)`: resolve um único equipamento aplicando overrides por postura (`STANCE_ATTACHMENT_OVERRIDES`), escala proporcional do herói (`CHARACTER_SCALE_OVERRIDES`) e espelhamento (`LEFT_HAND_MIRROR`) quando um item `handedness: 'either'` vai para a mão oposta. Compatível com chamadas de 2, 3 ou 4 argumentos.
- `resolveEquipmentLoadout(characterId, equippedItemIds, stance?)`: resolve um loadout completo sem sobrepor dois itens visíveis na mesma mão:
  1. Itens de mão fixa (`left`/`right`) e corporais/costas (`body`/`back`) são alocados primeiro.
  2. Itens flexíveis (`either`) ocupam a mão preferida livre; se ocupada, vão para a mão oposta com `positionOffset` e `rotationOffset` espelhados no plano YZ.
- `EquipmentAttachmentStance`: `'unarmed' | 'sword_1h' | 'heavy_2h' | 'sword_shield' | 'bow' | 'crossbow' | 'magic'` (estruturalmente compatível com `EquipmentStance`).
- `prepareCharacterGltfHierarchy`, `findSkeletonBone`, `clearAttachedEquipment`, `attachEquipmentToSkeleton`, `attachNecromancerSignatureProps`.

## Convenções de Orientação e Regras

- Empunhadura na origem `(0, 0, 0)`:
  - Armas corpo a corpo (`espada`, `espada-curta`, `adaga`, `machado`, `machado-duplo`, `martelo`): eixo longo em `+Y`.
  - Arcos (`arco-curto`, `arco-longo`): lâminas em `±Y`, corda voltada para `-X`, sempre em `LeftHand`.
  - Escudo (`escudo`): face frontal em `+Z`, sempre em `LeftHand`.
- `CHARACTER_SCALE_OVERRIDES` aplica escala proporcional a qualquer arma equipada pelo personagem (ex.: Samson `0.9`, Silas `1.02`), sem hardcode por arma.
- `clearAttachedEquipment` remove e limpa os grupos marcados (`vigilia-equipped:*`) sem tocar em nós `THREE.Bone`.
- Oculta os nós de apresentação soltos (`Espada`, `Espada_2`, `Cajado`, `Arco`, `Aljava`, `Caveira`) antes de calcular bounds para que armas nunca flutuem ao lado das miniaturas.
- Reaproveita os acessórios nativos do Necromante (`Cajado` → `RightHand`, `Caveira` → `LeftHand`).
- Armaduras rígidas (`armadura-de-couro`, `armadura-de-placas`, `cota-de-malha`) ficam com `visibleWhenEquipped: false` no corpo 3D para evitar clipping e são exibidas na ficha/inventário.
