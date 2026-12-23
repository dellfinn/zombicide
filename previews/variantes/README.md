# Variações da horda

![Seis miniaturas adicionais](catalogo.jpg)

- **Lerdo (Walker — 7 variantes em `variantes/` + 1 base = 8 no pool)**: `lerdo-01`..`lerdo-05`, `lerdo-v1`, `lerdo-v3`.
- **Corredor (Runner — 9 variantes em `variantes/` + 1 base = 10 no pool)**: `corredor-02`..`corredor-05`, `corredor-v1`..`corredor-v5`.
- **Balofo (Fatty — 9 variantes em `variantes/` + 1 base = 10 no pool)**: `balofo-01`..`balofo-05`, `balofo-v1`..`balofo-v4`.
- **Abominação (Abomination — 5 variantes em `variantes/` + 1 base = 6 no pool)**: `abominacao-01`..`abominacao-05`.

As variantes expandem a diversidade visual dos monstros spawnados (seleção determinística randomizada por `matchSeed` + `enemy.id` via `resolveEnemyVariantAsset`) e estão todas disponíveis no **Debug Studio 3D** (`/debug/studio`). Trocar a aparência preserva o tipo, o estoque de peças e as regras do jogo.

GLBs em metros, +Y para cima, +Z para frente, origem entre os pés (`Y = 0`), esqueleto canônico de 19 ossos compatível com `previews/animacoes/{lerdo,balofo,abominacao}.glb` e compressão Draco + WebP.
