# Geração 3D PBR em Lote no Google Colab (L4 / A100)

Guia oficial para qualquer pessoa que use este repositório gerar **múltiplos personagens e monstros 3D (`.glb` com textura PBR completa)** sem depender de GPU local nem do limite de 1 personagem/dia da ZeroGPU gratuita do Hugging Face.

## Qual modo escolher?

| Opção | Melhor uso | Custo / Cota |
| :--- | :--- | :--- |
| **Google Colab (`zombicide_batch_3d_colab.ipynb`)** | **Gerar vários personagens de uma vez** (ex.: todo o elenco em 1 sessão de 30–40 min) | **Google AI Pro** já inclui **200 unidades/mês** (~40 h em L4 ou ~12–15 h em A100) |
| **Hugging Face ZeroGPU (`npm run 3d:generate`)** | Gerar **1 personagem avulso** direto pelo terminal sem abrir o navegador | Grátis (**300 s/dia** com `HF_TOKEN` no `.env` → ~1 PBR completo/dia) |
| **Blender 5.3 local (`3d:optimize`, `3d:rig`, `3d:refine-face`)** | Otimização Draco/WebP, auto-rig canônico, olhos/dentes/Normal Map e QA | **100% local, grátis e ilimitado** no Mac |

---

## Passo a passo completo (5 minutos de setup)

### 1. Preparar as imagens limpas no seu Mac
Use os templates em [../PROMPTS_IMAGE_TO_3D.md](../PROMPTS_IMAGE_TO_3D.md) (fundo branco `#FFFFFF` puro, corpo inteiro, A-pose com mãos vazias e braços afastados do tronco) e salve em `previews/pipeline/generated/inputs/`.

Empacote tudo em um único ZIP com manifesto automático:
```bash
npm run 3d:colab-pack
```
Saída pronta para upload: `previews/pipeline/colab_export/zombicide_inputs_batch.zip`.

*(Opcional: para incluir também recortes `_back`/`_left`/`_right`, passe `-- --all-views`.)*

---

### 2. Abrir o notebook no Google Colab e rodar na GPU
1. Acesse <https://colab.research.google.com> (logado na sua conta **Google AI Pro**).
2. Vá em **Arquivo → Fazer upload de notebook** e envie:
   `tools/blender-characters/colab/zombicide_batch_3d_colab.ipynb`
3. No menu superior: **Ambiente de execução → Alterar tipo de ambiente de execução → GPU `L4` (24 GB)** ou **`A100` (40–80 GB)**.
   - **L4** é o melhor custo-benefício (consome bem menos unidades/hora e roda `PAINT_RESOLUTION=512` perfeitamente).
   - **A100** ativa automaticamente `PAINT_RESOLUTION=768` e é mais rápida para lotes grandes.
4. Clique em **Ambiente de execução → Executar tudo**.
5. Quando a **Célula 3** pedir upload, envie `zombicide_inputs_batch.zip` (ou ative `USE_GOOGLE_DRIVE = True` para lotes grandes salvando direto no Drive).
6. O notebook executa em **2 fases** para nunca estourar VRAM:
   - **Fase 1:** carrega o modelo de malha uma vez e gera todos os `*_shape.glb`.
   - **Fase 2:** libera a VRAM, carrega o modelo de pintura PBR uma vez e gera todos os `*_raw.glb`.
7. Ao final, o navegador baixa `zombicide_outputs_batch.zip`.

> **Importante para economizar suas unidades:** assim que o download terminar, vá em **Ambiente de execução → Desconectar e excluir ambiente de execução** para a GPU não ficar ligada ociosa.

---

### 3. Importar, otimizar, aplicar auto-rig e gerar turntables no Mac
Com 1 único comando, o script descompacta o ZIP, identifica arquétipo e esqueleto canônico de cada personagem, roda `optimize_for_web.py` (cabeça/olhos protegidos, `2048px` WebP + Draco + *smooth shading*), aplica `autorig_character.py` (sem Mixamo) e renderiza um turntable EEVEE de 4 ângulos:

```bash
npm run 3d:colab-import -- --zip ~/Downloads/zombicide_outputs_batch.zip
```

Flags úteis:
- `--dir <pasta>` em vez de `--zip` para importar uma pasta local de `.glb`s.
- `--skip-rig` se quiser apenas otimizar (ex.: personagens novos sem template ainda).
- `--skip-render` para importar mais rápido sem gerar PNGs de turntable.
- `--dry-run` para conferir quais arquivos/arquétipos serão processados antes de rodar.

Os arquivos sempre vão para `previews/pipeline/generated/` (`<id>_colab_raw.glb`, `<id>_colab_hq.glb`, `<id>_colab_rigged.glb` e `<id>_colab_turntable.png`), **sem nunca sobrescrever os 106 `.glb` ativos em `previews/`**.

---

### 4. Refino opcional de olhos/rosto/PBR e auditoria
Se algum personagem precisar de olhos emissivos 3D, dentes esculpidos ou Normal Map `2048px`:
```bash
npm run 3d:refine-face -- \
  --input previews/pipeline/generated/<id>_colab_rigged.glb \
  --output previews/pipeline/generated/<id>_colab_refined_rigged.glb
```

E para auditar o esqueleto e animações no padrão do projeto:
```bash
/Applications/Blender.app/Contents/MacOS/Blender --background \
  --python tools/blender-characters/audit_character.py -- \
  --id <id>_qa --label "<Nome>" --archetype <arquétipo> \
  --model previews/pipeline/generated/<id>_colab_rigged.glb \
  --anim previews/animacoes/<id>.glb \
  --visual-spec tools/blender-characters/visual_specs/<id>.json \
  --out-dir previews/pipeline/<id>_qa --iterations 5 --size 320
```

---

## Solução de problemas comuns

- **`CUDA out of memory` durante a pintura:** troque de T4 (16 GB) para **L4 (24 GB)** ou **A100 (40/80 GB)**, ou defina `AUTO_HIGH_RES = False` na Célula 4 (mantém `512px`).
- **Sessão caiu no meio do lote:** marque `USE_GOOGLE_DRIVE = True` na Célula 3 — como `SKIP_EXISTING = True` é o padrão, basta clicar em *Executar tudo* novamente que o notebook continua exatamente de onde parou.
- **Personagem ficou virado de costas/lado:** rode `npm run 3d:colab-import -- --zip ... --rotate-y 180` (ou `90` / `-90`) — 100% local, sem gastar GPU.
