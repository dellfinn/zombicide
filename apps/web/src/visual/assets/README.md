# Módulo `visual/assets/`

Registro tipado, cache compartilhado e carregador GLTF para todos os modelos 3D em `previews/` (142 arquivos GLB ativos, incluindo 31 variantes otimizadas/rigadas de Lerdo, Corredor, Balofo e Abominação em `previews/variantes/`; `previews/silas/silas.glb` é deliberadamente ignorado para evitar duplicação).

## Arquivos

- `assetManifest.ts`: catálogo tipado com caminho, escala, rotação, offset vertical, animações pareadas, nós de apresentação e fallbacks.
- `assetRegistry.ts`: resolução por ID lógico do motor, seleção determinística de variantes via hash FNV-1a (`resolveEnemyVariantAsset`, `getNecromancerPortalAsset`) e mapeamento de itens para GLBs de equipamento.
- `assetCache.ts`: cache de promessas e resultados `GLTF` para evitar múltiplos fetches/parses do mesmo GLB.
- `assetLoader.ts`: carregamento assíncrono com `GLTFLoader` + `DRACOLoader` (decoder local em `/draco/`) e clonagem esquelética independente via `SkeletonUtils.clone`.

## Disponibilização em dev, build e Docker

O plugin `vigilia-previews-assets` em `apps/web/vite.config.ts` serve `/previews/*.glb` diretamente da pasta raiz em `npm run dev` e copia automaticamente os GLBs ativos para `apps/web/dist/previews/` em `npm run build` (eliminando cópias versionadas duplicadas no Git).

O plugin `vigilia-draco-decoders` em `apps/web/vite.config.ts` serve os arquivos locais `draco_decoder.js`, `draco_decoder.wasm` e `draco_wasm_wrapper.js` a partir de `node_modules/three/examples/jsm/libs/draco/gltf/` em `/draco/` durante o dev e os copia para `apps/web/dist/draco/` no build (sem dependência de CDN externo).

`getEquipmentAsset` aceita os IDs do motor incluindo short-sword, battle-axe, longbow, fire-bolt e buckler. `equippedModels` lê as mãos equipadas e exibe o escudo do espaço de armadura quando a mão esquerda está livre. Objetos na mochila não são anexados ao esqueleto. Lanterna e elixir ainda não têm modelos próprios.
