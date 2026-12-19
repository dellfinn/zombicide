# Floor PBR Pipeline (`tools/floor-pipeline`)

Pipeline determinístico em **Go** (apenas biblioteca padrão + `cwebp`/`dwebp`) para gerar e auditar o catálogo de **12 superfícies PBR seamless (`1024×1024`) + 6 decalques (`512×512`) + `manifest.json`** do tabuleiro 3D de *Zombicide*.

## Pré-requisitos

- Go `1.24+` (validado em `go 1.27.5 darwin/arm64`)
- `cwebp` e `dwebp` (`brew install webp` — disponíveis em `/opt/homebrew/bin`)

Sempre garanta `/opt/homebrew/bin` no `PATH`:

```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
```

## Como regenerar todos os assets

```bash
cd tools/floor-pipeline
go run ./cmd/floorgen generate \
  --out ../../apps/web/public/textures/floor \
  --seed 20261219 \
  --size 1024
```

Saída gerada em `apps/web/public/textures/floor/`:
- `manifest.json` (versão `1`, resolução `1024`, decalques `512`, `texelScaleMeters: 2.5`)
- 36 mapas PBR `.webp` (`<id>_albedo.webp`, `<id>_normal.webp`, `<id>_roughness.webp`)
- 6 decalques alpha `.webp` em `decals/<id>.webp` (codificados em WebP lossless para preservar `alpha == 0` exato nas bordas)

## Como validar

```bash
cd tools/floor-pipeline
go run ./cmd/floorgen validate --dir ../../apps/web/public/textures/floor
```

Invariantes auditadas automaticamente pelo `floorgen validate`:
1. Schema e versão do `manifest.json` + presença exata dos 12 IDs reservados de piso e 6 IDs reservados de decalques.
2. Resolução `1024×1024` (`1:1`) em todos os mapas PBR e `512×512` em todos os decalques.
3. **Emenda zero (toroidal):** `maxEdgeSeamDelta <= 12.0` (escala `0..255`) em albedo, normal e roughness.
4. **Saturação contida:** `meanSaturation <= 0.28` em todos os albedos (paleta medieval sombria compatível com `BoardLighting`).
5. **Consistência intra-categoria:** desvio máximo de luminância média entre variantes da mesma categoria `<= 0.06` e desvio `<= 0.05` em relação à âncora da categoria.
6. **Normal maps OpenGL/Three.js:** canal Z médio `>= 180` (neutro `#8080FF`).
7. **Decalques sem recorte de borda:** borda externa (`x=0`, `x=W-1`, `y=0`, `y=H-1`) com `alpha == 0` e conteúdo visível no interior.

## Como rodar os testes de regressão

```bash
cd tools/floor-pipeline
go test -v ./...
```

## Como adicionar uma nova variante

1. Registre a especificação da variante em `internal/manifest/manifest.go` (`CatalogVariants()`), informando `ID`, `Category`, `MaterialFamily`, `Weight`, `AllowMirror`, `TargetLuminance`, `MaxSaturation` e `SeedOffset` único.
2. Implemente o avaliador toroidal `(u, v, seed) -> (albedo RGB, height, roughness)` em `internal/pbr/materials.go`, usando apenas funções periódicas de `internal/noise` (`Value2D`, `FBM2D`, `RidgedFBM2D`, `Worley2D`, `BrickGrid2D` com `rows` par quando `stagger != 0`), e registre-o no switch de `materialEvaluator`.
3. Rode `go test -v ./...`, regenere os assets com `floorgen generate` e confirme com `floorgen validate`.
