# Zombicide — Artes Limpas Organizadas (`references/cards/clean/`)

Acervo completo de artes limpas (sem moldura de carta) extraídas do ZBC_DB,
validadas por magic bytes e categorizadas para integração futura no jogo
(equipamentos, inimigos e sobreviventes).

## Resumo Geral

| Categoria | Com arte | Sem arte no catálogo | Total no catálogo | Cobertura Black Plague |
| --- | ---: | ---: | ---: | ---: |
| Equipamentos (`equipment/`) | 115 | 85 | 200 | 32/32 |
| Inimigos (`enemies/`) | 105 | 17 | 122 | 5/5 |
| Sobreviventes (`survivors/`) | 324 | 50 | 374 | 6/6 base + 6/6 Ultimate |
| **Total** | **544** | **152** | **696** | **100% da caixa base** |

## Estrutura de Pastas

### `equipment/`
- `equipment/armor/`: 5 imagens
- `equipment/enchantments/`: 11 imagens
- `equipment/familiars/`: 7 imagens
- `equipment/items/`: 16 imagens
- `equipment/melee/`: 39 imagens
- `equipment/mixed/`: 4 imagens
- `equipment/ranged/`: 12 imagens
- `equipment/shields/`: 5 imagens
- `equipment/spells/`: 16 imagens

### `enemies/`
- `enemies/abominations/`: 52 imagens
- `enemies/brutes/`: 5 imagens
- `enemies/necromancers/`: 29 imagens
- `enemies/runners/`: 3 imagens
- `enemies/swarms/`: 3 imagens
- `enemies/walkers/`: 13 imagens

### `survivors/`
- `survivors/black-plague/`: 6 sobreviventes da caixa base
- `survivors/black-plague-ultimate/`: 6 sobreviventes Ultimate
- `survivors/expansions/<caixa>/`: 312 sobreviventes em 45 caixas/expansões

## Arquivos de Índice (Prontos para o Jogo)

- `index.json`: resumo mestre, contagens, lista rápida de Black Plague e mapa de `base_card_ids` (`E05`–`E71`).
- `equipment.json`: catálogo bilíngue (PT-BR/EN) com stats de combate, categoria, sets, `base_card_ids` e caminho local da imagem.
- `enemies.json`: catálogo bilíngue (PT-BR/EN) com ações, dano, movimento, AP, regras e caminho local da imagem.
- `survivors.json`: catálogo com habilidades por nível (Azul/Amarelo/Laranja/Vermelho), função, caixa e caminho local da imagem.
- `catalog/`: cópia bruta original dos 3 catálogos JSON do ZBC_DB.

## Notas

- `E01`–`E04` (`Aaahh!!`) não existem no catálogo ZBC_DB; o projeto já possui arte local em `apps/web/src/visual/ui/assets/overlays/aaahh-zombie-art.webp`.
- Para reprocessar a partir de `zbc-db-imagens/`, execute:

```bash
python3 scripts/organize-zbc-db-art.py
```
