# Guia de Geração de Imagens — Personagens, Inimigos e Variantes

Todas as referências abaixo apontam para arquivos verificados em `references/`. Os dados estruturados equivalentes estão em [../manifest.json](../manifest.json).

> **Regra de ouro para encaixe de armas:** todo personagem (herói, zumbi ou variante) **deve ser gerado de mãos vazias**, braços afastados do tronco em **A-pose (~30°)** e dedos separados. Isso garante que o auto-rig crie `RightHandSocket` e `LeftHandSocket` limpos e que qualquer arma seja equipada sem atravessar roupa ou corpo.

---

## 1. Templates de Prompt

### A. Sobrevivente / Herói (`humanoid_hero`)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of [NOME], ideal as input for Image-to-3D reconstruction.

Inspect these reference images first:
- [reference_images do manifest.json]

Required visual design (realistic PBR dark-fantasy miniature / ZBrush game-asset render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO circular base, NO text, NO logos, NO watermarks, NO comic black outlines, NO weapons or items held in hands (completely empty relaxed open hands so 3D equipment sockets work).
- Full body completely visible from top of hair/hat to soles of boots, centered with ~12% white padding on all four sides.
- Pose: Neutral straight front A-pose, arms angled outward ~30 degrees away from torso, open relaxed hands with fingers clearly separated, feet planted shoulder-width apart pointing straight forward.
- Key landmarks: [landmarks do manifest.json].
- Lighting & finish: Even neutral studio softbox PBR lighting with crisp surface sculpting and natural roughness variation (skin, leather, metal, cloth), sharp readable eyes and face, zero crushed black shadows.
```

### B. Zumbi Humanoide / Variante (`humanoid_zombie`)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of [NOME] (medieval undead zombie), ideal as input for Image-to-3D reconstruction.

Inspect these reference images first:
- [reference_images do manifest.json]

Required visual design (realistic PBR dark-fantasy miniature render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO circular plastic base, NO text, NO logos, NO watermarks, NO black outlines, NO floating debris/smoke, NO weapons held in hands.
- Full body visible from top of head/hood to bare toes/boots, centered with ~12% white padding on all four sides.
- Pose: Front-facing zombie A-pose with arms separated ~30 degrees away from torso, open hands/claws clearly visible, legs slightly apart for clean silhouette separation.
- Key landmarks: [landmarks do manifest.json].
- Lighting & finish: Even neutral studio softbox PBR lighting without dark shadows over the face, crisp readable eye sockets and snarling jaw so Image-to-3D preserves facial anatomy.
```

### C. Brutamontes / Abominação / Aberração (`humanoid_brute`)

```text
Generate a single clean, ultra-detailed 3D-sculpted painted game-character studio render (full body, straight front view, centered with generous white margin) of [NOME] (massive medieval undead brute monster), ideal as input for Image-to-3D reconstruction.

Inspect these reference images first:
- [reference_images do manifest.json]

Required visual design (realistic PBR dark-fantasy miniature / ZBrush game-asset render, NOT 2D comic art):
- Pure solid flat white background (#FFFFFF), NO floor shadow, NO circular base, NO text, NO logos, NO watermarks, NO comic outlines, NO floating smoke/ribbons, NO weapons held in hands.
- Full body visible from top of head/hood to bare toes, centered with ~12% white padding on all four sides.
- Pose: Wide menacing front-facing brute A-pose with massive arms separated far away from the torso and head so fists/forearms NEVER merge into ribs or skull.
- Key landmarks: [landmarks do manifest.json].
- Lighting & finish: Even neutral studio softbox PBR lighting so eye sockets, teeth, rope/chains, bone spurs, veins, and torn cloth read sharply.
```

---

## 2. Heróis Base (`herois` — 6)

Destino: `previews/pipeline/generated/inputs/<id>_3d_ref.png` (`quality_tier: high`)

| ID | Altura / Escala Arma | Referências (clique para abrir) | Landmarks obrigatórios |
| :--- | :--- | :--- | :--- |
| `ann` | `1.76m` / `0.95` | [clean](../../../references/cards/clean/survivors/black-plague/ann.webp) · [id](../../../references/characters/id-ann.webp) · [portrait](../../../references/characters/portrait-ann.webp) | Cabelo ruivo comprido, corpete de couro escuro com ferro, cinto com bolsas, saia/túnica rasgada sobre calças, botas altas, **mãos vazias**. |
| `baldric` | `1.82m` / `1.00` | [clean](../../../references/cards/clean/survivors/black-plague/baldric.webp) · [id](../../../references/characters/id-baldric.webp) · [portrait](../../../references/characters/portrait-baldric.webp) | Mago idoso, barba branca longa, manto vermelho-vinho com bordados dourados, ombros cinza/ferro, cinto com grimório/bolsa, **mãos vazias**. |
| `clovis` | `1.88m` / `1.00` | [clean](../../../references/cards/clean/survivors/black-plague/clovis.webp) · [id](../../../references/characters/id-clovis.webp) · [portrait](../../../references/characters/portrait-clovis.webp) | Nobre cavaleiro de barba aparada, sobretudo azul-aço e vermelho, ombreiras metálicas com cota de malha, capa curta, grevas/botas, **mãos vazias**. |
| `nelly` | `1.75m` / `0.95` | [clean](../../../references/cards/clean/survivors/black-plague/nelly.webp) · [id](../../../references/characters/id-nelly.webp) · [portrait](../../../references/characters/portrait-nelly.webp) | Taberneira medieval, coque castanho bagunçado, vestido bege/marrom com espartilho, avental manchado, mangas arregaçadas, **mãos vazias**. |
| `samson` | `1.37m` / `0.78` | [clean](../../../references/cards/clean/survivors/black-plague/samson.webp) · [id](../../../references/characters/id-samson.webp) · [portrait](../../../references/characters/portrait-samson.webp) · [concept](../../../references/characters/ref_samson_concept.png) | Anão ferreiro compacto e musculoso, barba ruiva/castanha trançada, avental pesado de couro, manoplas e ombreira metálica, **mãos vazias**. |
| `silas` | `1.92m` / `1.02` | [clean](../../../references/cards/clean/survivors/black-plague/silas.webp) · [id](../../../references/characters/id-silas.webp) · [portrait](../../../references/characters/portrait-silas.webp) | Elfo patrulheiro alto, orelhas pontudas, cabelo loiro longo, capa/capuz verde-floresta, brigandina verde-musgo/marrom, braçadeiras, **mãos vazias**. |

---

## 3. Inimigos Base (`inimigos` — 6)

Destino: `previews/pipeline/generated/inputs/<id>_3d_ref.png`

| ID | Arquétipo / Tier / Altura | Referências (clique para abrir) | Landmarks obrigatórios |
| :--- | :--- | :--- | :--- |
| `abominacao` | `humanoid_brute` · `high` · `2.45m` | [clean](../../../references/cards/clean/enemies/abominations/standard-abomination.webp) · [mini](../../../references/cards/zombies/mAbomination-BP.webp) · [card](../../../references/cards/zombies/fAbomination-BP.webp) · [concept](../../../references/characters/ref_abominacao_concept.png) | Capuz rasgado, corda de forca no peito, ossos saindo dos antebraços inchados, tanga rasgada, pele necrótica com veias e sangue seco, olhos/dentes nítidos. |
| `aberracao` | `humanoid_brute` · `high` · `2.45m` | [clean](../../../references/cards/clean/enemies/abominations/standard-abomination.webp) · [mini](../../../references/cards/zombies/mAbomination-BP.webp) | Variante mutada/sombria da Abominação: esporões ósseos nos ombros/antebraços, correntes arrebentadas, farrapos escuros, pele cinza-arroxeada, olhos âmbar/pálidos. |
| `balofo` | `humanoid_brute` · `high` · `1.89m` | [clean](../../../references/cards/clean/enemies/brutes/brute.webp) · [mini](../../../references/cards/zombies/mFatty-BP.webp) · [card](../../../references/cards/zombies/fFatty-BP.webp) | Barriga inchada, ombros largos, pele esverdeada/pálida com sangue seco, avental/camisa medieval rasgada, rosto inchado com olhos fundos nítidos. |
| `corredor` | `humanoid_zombie` · `balanced` · `1.50m` | [clean](../../../references/cards/clean/enemies/runners/runner.webp) · [mini](../../../references/cards/zombies/mRunner-BP.webp) · [card](../../../references/cards/zombies/fRunner-BP.webp) | Magro, baixo e ágil, farrapos terrosos, rosto esquelético frenético, mãos em garra, pernas secas bem separadas. |
| `lerdo` | `humanoid_zombie` · `balanced` · `1.75m` | [clean](../../../references/cards/clean/enemies/walkers/walker.webp) · [mini](../../../references/cards/zombies/mWalkers-BP.webp) · [card](../../../references/cards/zombies/fWalkers-BP.webp) | Camponês medieval zumbi, pele acinzentada com hematomas, túnica cinza-marrom rasgada, cinto de corda, pés separados. |
| `necromante` | `humanoid_zombie` · `high` · `1.88m` | [clean](../../../references/cards/clean/enemies/necromancers/standard-necromancer.webp) · [mini](../../../references/cards/zombies/mNecromancer.webp) · [card](../../../references/cards/zombies/fNecromancer.webp) | Mago sombrio encapuzado, manto longo rasgado preto/cinza-esverdeado, rosto cadavérico, adornos de ossos/cordas, **mãos vazias** (`Cajado` e `Caveira` são separados). |

---

## 4. Variantes de Zumbis (`variantes` — 6)

Destino: `previews/pipeline/generated/inputs/<id>_3d_ref.png` (`quality_tier: balanced`)

| ID | Arquétipo / Altura | Referências (clique para abrir) | Landmarks obrigatórios |
| :--- | :--- | :--- | :--- |
| `balofo-monge` | `humanoid_brute` · `1.89m` | [mini](../../../references/cards/zombies/mFatty-BP-2.webp) · [clean](../../../references/cards/clean/enemies/brutes/brute.webp) | Hábito/batina marrom rasgada, capuz caído, cinto de corda grossa, cabeça com tonsura, corpo inchado. |
| `corredor-esguio` | `humanoid_zombie` · `1.50m` | [mini](../../../references/cards/zombies/mRunner-BP-2.webp) · [clean](../../../references/cards/clean/enemies/runners/runner.webp) | Corpo esquálido com costelas marcadas sob trapos escuros/bege, cabelo ralo, garras longas, pernas separadas. |
| `lerda-touca` | `humanoid_zombie` · `1.72m` | [card](../../../references/cards/zombies/fWalkers-BP.webp) · [clean](../../../references/cards/clean/enemies/walkers/walker.webp) | Camponesa zumbi com touca/coifa de linho encardida, blusa rasgada, saia longa suja de lama e avental gasto. |
| `lerda-vestido` | `humanoid_zombie` · `1.72m` | [card](../../../references/cards/zombies/fWalkers-BP.webp) · [clean](../../../references/cards/clean/enemies/walkers/walker.webp) | Mulher zumbi de cabelo solto desgrenhado, vestido medieval desbotado (vinho/marrom/oliva) rasgado na barra, pés visíveis. |
| `lerdo-guarda` | `humanoid_zombie` · `1.75m` | [mini](../../../references/cards/zombies/mWalkers-BP-2.webp) · [clean](../../../references/cards/clean/enemies/walkers/walker.webp) | Guarda medieval zumbi, elmo de ferro enferrujado amassado, brigandina/tabardo rasgado sobre malha, botas pesadas, **mãos vazias**. |
| `lerdo-tunica` | `humanoid_zombie` · `1.75m` | [mini](../../../references/cards/zombies/mWalkers-BP.webp) · [clean](../../../references/cards/clean/enemies/walkers/walker.webp) | Aldeão masculino em túnica verde-oliva/marrom rasgada, cinto de couro caído, calças puídas e botas velhas. |
