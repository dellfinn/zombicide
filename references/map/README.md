# Referências de Mapa (`references/map/`)

Este diretório contém as **18 faces oficiais completas (`1R`–`9V`)** do tabuleiro de *Zombicide: Black Plague* em `references/map/tiles/`:

- `tiles/BP-tile-1R.webp` … `tiles/BP-tile-9V.webp` (**500×500 px**, WebP, integrais sem recorte).
- Todas as 18 faces são carregadas automaticamente pela Mesa 3D (`apps/web/src/visual/board/referenceTextures.ts`) e pelo Acervo 2D (`apps/web/src/Mission.tsx`), cobrindo **100% das 11 missões (Quests 0 a 10)** sem peças ausentes ou recortadas.
