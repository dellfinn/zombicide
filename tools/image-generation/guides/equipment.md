# Guia de Geração de Imagens — Equipamentos, Armas e Armaduras (`31` itens)

Todas as referências abaixo apontam para arquivos verificados em `references/cards/clean/equipment/`. Os metadados estruturados estão em [../manifest.json](../manifest.json) e o contrato de encaixe no jogo está em `apps/web/src/visual/equipment/attachmentConfig.ts`.

> **Destino padrão:** `previews/pipeline/generated/inputs/equipment/<id>_3d_ref.png` (`1024×1024`, PNG, fundo `#FFFFFF` puro).
> **Regra de ouro:** **ZERO mãos segurando o item**, **ZERO inclinação diagonal** em armas verticais, e **fidelidade total à arte da carta** em estilo PBR 3D realista (sem contorno preto 2D).

---

## 1. Contrato de Eixos e Escala no Jogo (`previews/equipamentos/*.glb`)

| Família | Origem `(0,0,0)` no `.glb` | Eixo canônico | Exibição no personagem |
| :--- | :--- | :--- | :--- |
| **Corpo a corpo** (7) | Centro da empunhadura | Lâmina/cabeça em **`+Y`** | `RightHandSocket` (`LeftHandSocket` no dual-wield) |
| **Arcos** (2) | Centro do punho | Lâminas em **`±Y`**, corda em **`-X`** | `LeftHandSocket` |
| **Bestas** (4) | Empunhadura traseira | Disparo em **`+Y`**, trilho/topo em **`+Z`** | `RightHandSocket` |
| **Escudo** (1) | Alça traseira | Face frontal em **`+Z`**, topo em **`+Y`** | `LeftHandSocket` |
| **Magia / Utilitários** (7) | Ponto de pegada | Eixo longo em **`+Y`** (capa do grimório em `+Z`) | `LeftHandSocket` / `RightHandSocket` |
| **Armaduras** (3) | Centro do torso | Frente em **`+Z`**, topo em **`+Y`** | Inventário/ficha 3D (`visibleWhenEquipped: false`) |
| **Munição / Suprimentos** (7) | Cauda (flecha/virote) ou centro | Ponta em **`+Y`** (munição) | Projétil animado ou inventário (`visibleWhenEquipped: false`) |

> **Atenção especial — `tocha.glb`:** o teste `tools/blender-equipment/tests/all_equipment_glb.test.mjs` exige que `tocha.glb` possua dois nós separados (`Cabo` e `Chama` com material `emissive`). Gere a imagem da tocha **apagada** (ou com ponta compacta de pano/piche), para que a chama emissiva seja adicionada no Blender.

---

## 2. Templates de Prompt por Família

### A. Armas Corpo a Corpo (estritamente vertical!)

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval [NOME] weapon, ideal as input for Image-to-3D reconstruction.

Inspect this official reference image first:
- [reference_images do manifest.json]

Required visual design (realistic PBR dark-fantasy game asset, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO ground, NO stand, NO hand holding it, NO text, NO logos, NO comic outlines, NO blood splatters floating in air.
- Strictly VERTICAL straight-up orientation centered in frame: pommel/butt at the bottom, blade/axe-head/hammer-head straight up at the top, ZERO diagonal tilt, ~12% white padding on all four sides.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting showing crisp forged steel, dark aged wood grain, worn leather grip wraps, and subtle battle scratches.
```

### B. Arcos (`arco-curto`, `arco-longo`)

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval [NOME] bow, ideal as input for Image-to-3D reconstruction.

Inspect this official reference image first:
- [reference_images do manifest.json]

Required visual design:
- Pure solid flat white background (#FFFFFF), NO shadow, NO stand, NO hand, NO text, NO comic outlines, NO arrow knocked.
- Strictly VERTICAL upright side-profile view, centered with ~12% white padding: grip in the middle, bow limbs curved straight up/down, taut bowstring clearly visible on the LEFT side (-X) of the bow.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting with realistic wood grain, leather grip, horn/metal tips.
```

### C. Bestas (`besta`, `besta-de-mao`, `besta-de-repeticao`, `besta-orc`)

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval [NOME] crossbow, ideal as input for Image-to-3D reconstruction.

Inspect this official reference image first:
- [reference_images do manifest.json]

Required visual design:
- Pure solid flat white background (#FFFFFF), NO shadow, NO stand, NO hand, NO text, NO comic outlines, NO floating bolt.
- Clean elevated 3/4 front-top studio angle clearly revealing the full wooden stock, metal bolt rail on top, wide curved steel prod bow arms, front stirrup, trigger lever, and taut bowstring, centered with ~12% white padding.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting with crisp wood, dark forged iron, leather lashing, and rivets.
```

### D. Escudo (`escudo`)

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval [NOME] shield, ideal as input for Image-to-3D reconstruction.

Inspect this official reference image first:
- [reference_images do manifest.json]

Required visual design:
- Pure solid flat white background (#FFFFFF), NO shadow, NO stand, NO arm/hand, NO text, NO comic outlines.
- Straight symmetrical FRONT view facing the viewer directly, upright vertical, centered with ~12% white padding on all four sides.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting showing battered wood planks, riveted iron rim, scratched painted heraldry/boss.
```

### E. Armaduras (`armadura-de-couro`, `cota-de-malha`, `armadura-de-placas`)

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval [NOME] torso armor piece, ideal as input for Image-to-3D reconstruction (3D inventory display).

Inspect this official reference image first:
- [reference_images do manifest.json]

Required visual design:
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO text, NO comic outlines.
- Hollow armor displayed on an INVISIBLE mannequin (strictly NO human body, NO head, NO arms, NO visible wooden/plastic mannequin stand).
- Straight upright FRONT view, centered with ~12% white padding on all four sides.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting with crisp metal rings/plates, stitched leather straps, buckles, and realistic wear.
```

### F. Magia, Pergaminhos, Tocha e Bílis de Dragão

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval fantasy [NOME], ideal as input for Image-to-3D reconstruction.

Inspect these reference images first:
- [reference_images do manifest.json]

Required visual design:
- Pure solid flat white background (#FFFFFF), NO shadow, NO stand, NO hand, NO text/letters readable, NO comic outlines, NO floating sparks/smoke/fire plumes.
- Upright straight FRONT view centered with ~12% white padding on all four sides.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting with distinct glass, wax, leather, parchment, wood, or forged metal roughness.
```

### G. Munição e Suprimentos (`flecha`, `virote`, `agua`, `macas`, `carne-seca`, `pao`, `suprimentos`)

```text
Generate a single clean, ultra-detailed 3D-sculpted PBR game-asset studio render of a medieval [NOME], ideal as input for Image-to-3D reconstruction.

Inspect these reference images first:
- [reference_images do manifest.json]

Required visual design:
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO table, NO hand, NO text, NO comic outlines.
- For arrows/bolts: strictly ONE single projectile oriented straight vertically (fletching/nock at bottom, steel tip at top). For supplies: centered upright front or slightly elevated 3/4 view with ~12% white padding.
- Key landmarks: [landmarks do manifest.json].
- Lighting: Even neutral studio softbox PBR lighting with realistic natural textures.
```

---

## 3. Catálogo Completo dos 31 Equipamentos

### Corpo a corpo (7)

| ID | Cartas | Tam. alvo | Referência | Notas / Landmarks |
| :--- | :--- | :--- | :--- | :--- |
| `adaga` | E05–E08 | `0.35m` | [dagger.webp](../../../references/cards/clean/equipment/melee/dagger.webp) | Lâmina curta de 2 gumes, guarda reta escura, cabo de couro. |
| `espada-curta` | E40–E43 | `0.68m` | [short-sword.webp](../../../references/cards/clean/equipment/melee/short-sword.webp) | Lâmina curta larga com fuller, guarda simples, cabo de 1 mão. |
| `espada` | E38–E39 | `0.95m` | [sword.webp](../../../references/cards/clean/equipment/melee/sword.webp) | Espada reta de cavalaria, guarda em cruz, pomo facetado. |
| `espada-longa` | E46–E47 | `1.28m` | [great-sword.webp](../../../references/cards/clean/equipment/melee/great-sword.webp) | Montante pesada 2 mãos, guarda grande, cabo longo de couro. |
| `machado` | E52–E53 | `0.78m` | [axe.webp](../../../references/cards/clean/equipment/melee/axe.webp) | Lâmina curva única em ferro forjado, cabo de madeira com anéis. |
| `machado-duplo` | *(variante)* | `1.18m` | [great-axe.webp](../../../references/cards/clean/equipment/melee/great-axe.webp) | Cabeça simétrica de lâmina dupla, cabo longo reforçado. |
| `martelo` | E54–E55 | `1.12m` | [hammer.webp](../../../references/cards/clean/equipment/melee/hammer.webp) | Martelo de guerra pesado, bloco chanfrado, cabo com braçadeiras. |

### Distância (6)

| ID | Cartas | Tam. alvo | Referência | Notas / Landmarks |
| :--- | :--- | :--- | :--- | :--- |
| `arco-curto` | E11–E12 | `1.05m` | [short-bow.webp](../../../references/cards/clean/equipment/ranged/short-bow.webp) | Arco recurvo de madeira clara/média, corda à esquerda, sem flecha. |
| `arco-longo` | E13–E14 | `1.48m` | [longbow.webp](../../../references/cards/clean/equipment/ranged/longbow.webp) | Arco longo de teixo, pontas de chifre/metal, corda à esquerda, sem flecha. |
| `besta` | E18–E19 | `0.78m` | [crossbow.webp](../../../references/cards/clean/equipment/ranged/crossbow.webp) | Coronha de madeira, arco transversal de aço, estribo frontal. |
| `besta-de-mao` | E20–E21 | `0.42m` | [hand-crossbow.webp](../../../references/cards/clean/equipment/ranged/hand-crossbow.webp) | Besta compacta estilo pistola de 1 mão, arco curto metálico. |
| `besta-de-repeticao` | E22–E23 | `0.82m` | [repeating-crossbow.webp](../../../references/cards/clean/equipment/ranged/repeating-crossbow.webp) | Caixa superior de virotes e alavanca lateral de engatilhamento. |
| `besta-orc` | E24 *(Vault)* | `0.86m` | [orcish-crossbow.webp](../../../references/cards/clean/equipment/mixed/orcish-crossbow.webp) | Besta brutalista orc com metal espesso, pontas serrilhadas e ossos. |

### Escudo e Armaduras (4)

| ID | Cartas | Tam. alvo | Referência | Notas / Landmarks |
| :--- | :--- | :--- | :--- | :--- |
| `escudo` | E36–E37 | `0.64m` | [shield.webp](../../../references/cards/clean/equipment/shields/shield.webp) | Frente simétrica, borda rebitada de ferro, bossa central. |
| `armadura-de-couro` | E15–E16 | `0.72m` | [leather-armor.webp](../../../references/cards/clean/equipment/armor/leather-armor.webp) | Couraça de couro oca (inventário, sem corpo/manequim). |
| `cota-de-malha` | E33–E34 | `0.78m` | [chainmail-armor.webp](../../../references/cards/clean/equipment/armor/chainmail-armor.webp) | Hauberk de anéis de aço escuro oco (inventário, sem corpo). |
| `armadura-de-placas` | E17 | `0.82m` | [plate-armor.webp](../../../references/cards/clean/equipment/armor/plate-armor.webp) | Peitoral de aço com ombreiras oco (inventário, sem corpo). |

### Magia e Utilitários de Mão (7)

| ID | Cartas | Tam. alvo | Referências | Notas / Landmarks |
| :--- | :--- | :--- | :--- | :--- |
| `grimorio` | *(genérico)* | `0.34m` | [fireball.webp](../../../references/cards/clean/equipment/spells/fireball.webp) · [inferno.webp](../../../references/cards/clean/equipment/spells/inferno.webp) | Tomo grosso em couro carmesim/escuro com fecho de bronze. |
| `grimorio-azul` | *(variante)* | `0.34m` | [mana-blast.webp](../../../references/cards/clean/equipment/spells/mana-blast.webp) · [lightning-bolt.webp](../../../references/cards/clean/equipment/spells/lightning-bolt.webp) | Tomo grosso em couro azul-cobalto com cantoneiras prateadas. |
| `pergaminho` | *(genérico)* | `0.36m` | [healing.webp](../../../references/cards/clean/equipment/enchantments/healing.webp) · [repulse.webp](../../../references/cards/clean/equipment/enchantments/repulse.webp) | Rolo medieval amarrado com cordão e selo vermelho discreto. |
| `pergaminho-feitico` | E29–E30, E44–E45, E48, E62–E63, E65–E66 | `0.38m` | [fireball.webp](../../../references/cards/clean/equipment/spells/fireball.webp) · [death-strike.webp](../../../references/cards/clean/equipment/spells/death-strike.webp) | Rolo arcano com bastões de bronze, selo carmesim e runas âmbar. |
| `pergaminho-encantamento` | E35, E49, E64, E71 | `0.38m` | [speed.webp](../../../references/cards/clean/equipment/enchantments/speed.webp) · [invisibility.webp](../../../references/cards/clean/equipment/enchantments/invisibility.webp) | Rolo com pontas prateadas, selo azul-safira e brilho ciano sutil. |
| `tocha` | E67–E70 | `0.62m` | [torch.webp](../../../references/cards/clean/equipment/items/torch.webp) | Cabo de madeira com estopa no topo (**gerar apagada**; `Chama` é nó separado no Blender). |
| `bilis-de-dragao` | E25–E28 | `0.28m` | [dragon-bile.webp](../../../references/cards/clean/equipment/items/dragon-bile.webp) | Frasco alquímico verde-escuro com líquido esmeralda/limão e cesto de couro. |

### Munição e Suprimentos (7)

| ID | Cartas | Tam. alvo | Referências | Notas / Landmarks |
| :--- | :--- | :--- | :--- | :--- |
| `flecha` | E56–E58 | `0.78m` | [plenty-of-arrows.webp](../../../references/cards/clean/equipment/items/plenty-of-arrows.webp) | **1 única flecha** vertical, penas na base, ponta broadhead no topo. |
| `virote` | E59–E61 | `0.36m` | [plenty-of-bolts.webp](../../../references/cards/clean/equipment/items/plenty-of-bolts.webp) | **1 único virote** vertical curto/grosso, ponta bodkin pesada. |
| `agua` | E09–E10 | `0.28m` | [water.webp](../../../references/cards/clean/equipment/items/water.webp) | Cantil medieval de couro/barro selado com tampa de madeira. |
| `macas` | E50–E51 | `0.24m` | [apples.webp](../../../references/cards/clean/equipment/items/apples.webp) | 3–4 maçãs rústicas vermelhas/amareladas agrupadas. |
| `carne-seca` | E31–E32 | `0.28m` | [salted-meat.webp](../../../references/cards/clean/equipment/items/salted-meat.webp) | Presunto/carne curada medieval amarrada com barbante. |
| `pao` | *(cenário)* | `0.24m` | [salted-meat.webp](../../../references/cards/clean/equipment/items/salted-meat.webp) · [apples.webp](../../../references/cards/clean/equipment/items/apples.webp) | *(Ref. de estilo)* Boule rústico medieval de casca rachada dourada. |
| `suprimentos` | *(genérico)* | `0.36m` | [water.webp](../../../references/cards/clean/equipment/items/water.webp) · [salted-meat.webp](../../../references/cards/clean/equipment/items/salted-meat.webp) · [apples.webp](../../../references/cards/clean/equipment/items/apples.webp) | *(Ref. de estilo)* Bolsa de couro com cantil e embrulhos de ração. |
