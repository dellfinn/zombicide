# Central de Geração de Imagens-Base para 3D (`tools/image-generation/`)

Pasta única e autocontida com **todas as instruções, prompts padronizados, caminhos verificados das artes de referência e validador automático** para que qualquer agente de IA (ou artista humano) gere as imagens-base 2D (render de estúdio PBR em fundo `#FFFFFF`) usadas pelo pipeline Image-to-3D (`Hunyuan3D-2.1` no Colab → Blender 5.3 → Three.js).

> **Princípio:** as artes originais **não** ficam duplicadas aqui — elas continuam em `references/` como fonte única da verdade. O arquivo [manifest.json](manifest.json) mapeia cada um dos **49 assets ativos do jogo** (`6` heróis, `6` inimigos base, `6` variantes e `31` equipamentos) para os seus caminhos exatos de referência e destino.

---

## Estrutura da Pasta

| Arquivo | Função |
| :--- | :--- |
| [manifest.json](manifest.json) | **Fonte da verdade legível por máquina** (`49` assets com `id`, `reference_images`, `output_path`, `target_glb`, `archetype`, `height_m`, `target_length_m`, contrato de pose/empunhadura e `landmarks`). |
| [guides/characters.md](guides/characters.md) | Prompts e tabelas completas para os **6 heróis**, **6 inimigos base** e **6 variantes de zumbis** (todos com links clicáveis para as referências). |
| [guides/equipment.md](guides/equipment.md) | Prompts por família (corpo a corpo, arco, besta, escudo, armadura, magia/utilitários e munição/suprimentos) + tabela dos **31 equipamentos** alinhada com `attachmentConfig.ts`. |
| [guides/future-expansions.md](guides/future-expansions.md) | Como descobrir e cadastrar novos sobreviventes, inimigos ou equipamentos usando o acervo de **544 artes limpas** em `references/cards/clean/`. |
| [validate_catalog.py](validate_catalog.py) | CLI em Python puro que valida se 100% das referências e GLBs existem, mostra o que já foi gerado vs. pendente e verifica magic bytes/dimensões dos PNGs gerados. |
| [tests/test_catalog.py](tests/test_catalog.py) | Testes automatizados garantindo cobertura total dos `.glb` ativos em `previews/` e integridade de todos os caminhos. |

---

## Loop Padrão para Outra IA (5 Passos)

1. **Ver o que falta gerar:**
   ```bash
   python3 tools/image-generation/validate_catalog.py --pending
   # Ou filtrando por categoria (herois | inimigos | variantes | equipamentos):
   python3 tools/image-generation/validate_catalog.py --pending --category equipamentos --json
   ```
2. **Abrir as imagens de referência exatas** listadas em `reference_images` no `manifest.json` (ou nas tabelas de [guides/characters.md](guides/characters.md) e [guides/equipment.md](guides/equipment.md)).
3. **Montar o prompt** usando o template da categoria/família + os `landmarks` específicos daquele item.
4. **Gerar e salvar o PNG** em `output_path` (`1024×1024`, PNG, fundo `#FFFFFF` sólido puro):
   - Personagens, inimigos e variantes → `previews/pipeline/generated/inputs/<id>_3d_ref.png`
   - Equipamentos → `previews/pipeline/generated/inputs/equipment/<id>_3d_ref.png`
5. **Validar as saídas e inspecionar visualmente:**
   ```bash
   python3 tools/image-generation/validate_catalog.py --check-outputs
   ```
   **Nunca** sobrescreva `.glb` em `previews/` nesta etapa — esta pasta produz apenas as imagens-base 2D.

---

## Regras Universais Anti-Artefato (Obrigatórias para 100% dos Assets)

- **Fundo `#FFFFFF` puro e liso:** sem gradiente, sem sombra no chão, sem disco/base de miniatura, sem cenário, sem fumaça/partículas soltas.
- **Zero texto e zero contorno 2D:** render realista PBR estilo *sculpt* 3D / ZBrush / miniatura pintada de dark fantasy — **não** ilustração de quadrinhos com traço preto.
- **Margem branca generosa (~12% nas 4 bordas):** objeto ou personagem 100% dentro do quadro, nada cortado.
- **Iluminação neutra de estúdio (*softbox*):** sem áreas pretas esmagadas no rosto, nos olhos ou em detalhes metálicos escuros.
- **Personagens sempre de mãos vazias em A-pose (~30°):** as armas são anexadas depois via sockets (`RightHandSocket`/`LeftHandSocket`).
- **Armas sempre isoladas e sem mãos segurando:** orientação reta/vertical para corpo a corpo, arcos, flecha, virote e tocha.

---

## Prompt Mestre para Delegar a Outra IA (Copiar e Colar)

```text
Você vai gerar imagens-base 2D (render de estúdio PBR, fundo #FFFFFF puro, 1024x1024 PNG) para reconstrução Image-to-3D no repositório Vigília de Cinzas (Zombicide: Black Plague).

Siga exatamente este fluxo:
1. Leia `tools/image-generation/README.md` e `tools/image-generation/manifest.json`.
2. Rode `python3 tools/image-generation/validate_catalog.py --pending --category <CATEGORIA> --json` (ou filtre pelos IDs: <LISTA_DE_IDS>).
3. Para cada item pendente:
   - Leia o template de prompt correspondente em `tools/image-generation/guides/characters.md` ou `tools/image-generation/guides/equipment.md`.
   - Abra/inspecione visualmente TODOS os caminhos em `reference_images` antes de gerar.
   - Gere a imagem 1024x1024 em estilo render PBR 3D realista (sem sombra no chão, sem base, sem texto, sem contorno 2D, sem mãos segurando armas e com ~12% de margem branca).
   - Salve exatamente no caminho `output_path` do manifest.
4. Ao finalizar, rode `python3 tools/image-generation/validate_catalog.py --check-outputs` e me mostre uma prancha/resumo visual dos arquivos gerados para aprovação antes de enviar para o pipeline 3D.
5. Não sobrescreva nenhum `.glb` em `previews/` e não altere imagens já aprovadas sem pedir.
```

---

## Próxima Etapa (Depois que as Imagens Forem Aprovadas)

- **Personagens/Zumbis (lote no Google Colab Pro → Blender 5.3 → Auto-Rig):** [tools/blender-characters/colab/README.md](../blender-characters/colab/README.md) e [tools/blender-characters/PROMPTS_IMAGE_TO_3D.md](../blender-characters/PROMPTS_IMAGE_TO_3D.md).
- **Contrato de encaixe universal de equipamentos no jogo:** `apps/web/src/visual/equipment/attachmentConfig.ts` e `previews/equipamentos/README.md`.
