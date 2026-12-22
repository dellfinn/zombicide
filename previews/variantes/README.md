# Variações da horda

![Seis miniaturas adicionais](catalogo.jpg)

- **Lerdo (Walker — 11 variantes em `variantes/` + 1 base = 12 no pool)**: `lerdo-guarda`, `lerda-touca`, `lerda-vestido`, `lerdo-tunica`, `lerdo-01`..`lerdo-05`, `lerdo-v1`, `lerdo-v3`.
- **Corredor (Runner — 11 variantes em `variantes/` + 1 base = 12 no pool)**: `corredor-esguio`, `corredor-01`..`corredor-05`, `corredor-v1`..`corredor-v5`.
- **Balofo (Fatty — 10 variantes em `variantes/` + 1 base = 11 no pool)**: `balofo-monge`, `balofo-01`..`balofo-05`, `balofo-v1`..`balofo-v4`.
- **Abominação (Abomination — 5 variantes em `variantes/` + `abominacao`/`aberracao` = 7 no pool)**: `abominacao-01`..`abominacao-05`.

As variantes expandem a diversidade visual dos monstros spawnados (seleção determinística randomizada por `matchSeed` + `enemy.id` via `resolveEnemyVariantAsset`) e estão todas disponíveis no **Debug Studio 3D** (`/debug/studio`). Trocar a aparência preserva o tipo, o estoque de peças e as regras do jogo.

GLBs em metros, +Y para cima, +Z para frente, origem entre os pés (`Y = 0`), esqueleto canônico de 19 ossos compatível com `previews/animacoes/{lerdo,corredor,balofo,abominacao}.glb` e compressão Draco + WebP.
