# Expansões e Novos Assets Futuros

O repositório já possui **544 artes limpas** prontas para serem transformadas em modelos 3D em `references/cards/clean/`. Use este guia quando precisar gerar imagens para heróis, inimigos ou equipamentos além da caixa base (**49** assets já catalogados em [../manifest.json](../manifest.json)).

---

## 1. Onde Encontrar as Artes de Referência

| Acervo | Índice JSON | Pasta de imagens | Quantidade |
| :--- | :--- | :--- | ---: |
| Sobreviventes (Black Plague Ultimate + 45 expansões) | [survivors.json](../../../references/cards/clean/survivors.json) | `references/cards/clean/survivors/` | 324 |
| Inimigos (Abominações, Brutamontes, Necromantes, Corredores, Lerdo, Enxames) | [enemies.json](../../../references/cards/clean/enemies.json) | `references/cards/clean/enemies/` | 105 |
| Equipamentos (Armas, Escudos, Armaduras, Feitiços, Encantamentos, Familiares, Itens) | [equipment.json](../../../references/cards/clean/equipment.json) | `references/cards/clean/equipment/` | 115 |
| Resumo mestre | [index.json](../../../references/cards/clean/index.json) | `references/cards/clean/` | **544** |

### Consulta rápida por Python (ex.: buscar um herói ou arma nova)

```bash
python3 - <<'PY'
import json
data = json.load(open("references/cards/clean/equipment.json"))
items = data if isinstance(data, list) else data.get("items", [])
for x in items:
    txt = (x.get("name_pt", "") + " " + x.get("name_en", "") + " " + x.get("slug", "")).lower()
    if "flaming" in txt or "dwarven" in txt:
        print(x.get("slug"), "|", x.get("category"), "|", x.get("image_path") or x.get("imagePath"))
PY
```

---

## 2. Como Cadastrar um Novo Asset no Pipeline

1. **Adicione o item em [../manifest.json](../manifest.json)** seguindo o mesmo formato:
   - Use um `id` em `kebab-case` (compatível com o futuro `<id>.glb`).
   - Aponte `reference_images` para caminhos relativos dentro de `references/` (verifique com [../validate_catalog.py](../validate_catalog.py)).
   - Defina `output_path`:
     - Personagens/inimigos → `previews/pipeline/generated/inputs/<id>_3d_ref.png`
     - Equipamentos → `previews/pipeline/generated/inputs/equipment/<id>_3d_ref.png`
2. **Gere a imagem** usando o template adequado de [characters.md](characters.md) ou [equipment.md](equipment.md).
3. **Valide o catálogo e a imagem gerada:**
   ```bash
   python3 tools/image-generation/validate_catalog.py --check-outputs
   ```
4. **Se for um novo herói jogável (pós-geração 3D):**
   - Rode o auto-rig canônico para criar `RightHandSocket` e `LeftHandSocket`.
   - Adicione **1 linha** com a escala proporcional (`altura_m / 1.85`) em `CHARACTER_SCALE_OVERRIDES` dentro de `apps/web/src/visual/equipment/attachmentConfig.ts`.
   - Rode o teste de orientação para garantir que todas as armas encaixam sem clipping:
     ```bash
     node --test apps/web/src/visual/equipment/tests/socketOrientation.test.ts
     ```
