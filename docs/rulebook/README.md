# Guia Extraído — Zombicide: Black Plague (IA-Ready)

Documentação estruturada extraída de [`docs/rulebook-black-plague.pdf`](../rulebook-black-plague.pdf) para consulta rápida por humanos e agentes de IA (regras, habilidades, itens/cofres, inimigos, dificuldades e todas as 11 missões com mapas em PNG).

## Arquivos disponíveis

- [`rules.md`](rules.md) — Regras completas (páginas 2–37 e resumo da rodada na p. 56).
- [`skills.md`](skills.md) — Glossário completo de habilidades (páginas 51–54).
- [`quests.md`](quests.md) — Resumo consolidado de todas as missões (Quests 0 a 10).
- [`quests.json`](quests.json) — Catálogo estruturado em JSON das 11 missões (metadados, peças, grid, objetivos, regras especiais, legendas e caminhos de imagem).
- `quests/quest-00.md` … `quests/quest-10.md` — Um arquivo individual por missão.
- `maps/quest-00-map.png` … `maps/quest-10-map.png` — Renderizações em alta resolução (144 DPI) dos mapas de cada missão.

## Imagens de referência geral

- [`images/p03-components.png`](images/p03-components.png) — p. 3: Game Components (Tiles, Miniatures, Dashboards, Cards)
- [`images/p07-setup.png`](images/p07-setup.png) — p. 7: Board & Survivor Dashboard Setup
- [`images/p10-line-of-sight.png`](images/p10-line-of-sight.png) — p. 10: Line of Sight Diagrams
- [`images/p11-movement.png`](images/p11-movement.png) — p. 11: Movement & Zones Diagrams
- [`images/p12-equipment-card.png`](images/p12-equipment-card.png) — p. 12: Reading an Equipment Card
- [`images/p18-zombies.png`](images/p18-zombies.png) — p. 18: The Zombies Reference (Stats & Types)
- [`images/p56-round-summary.png`](images/p56-round-summary.png) — p. 56: Game Round Summary (Quick Reference)

## Resumo das 11 Missões

|   # | Missão                      | Dificuldade | Sobreviventes | Duração     | Peças                              | Arquivo                             |
| --: | --------------------------- | ----------- | ------------- | ----------- | ---------------------------------- | ----------------------------------- |
|   0 | **TUTORIAL: DANSE MACABRE** | EASY        | 4+ SURVIVORS  | 45 MINUTES  | 4V, 9R                             | [`quest-00.md`](quests/quest-00.md) |
|   1 | **BIG GAME HUNTING**        | EASY        | 6+ SURVIVORS  | 60 MINUTES  | 1V, 2R, 8V, 9V                     | [`quest-01.md`](quests/quest-01.md) |
|   2 | **THE BLACK BOOK**          | EASY        | 6+ SURVIVORS  | 60 MINUTES  | 4V, 5R, 7V, 8R                     | [`quest-02.md`](quests/quest-02.md) |
|   3 | **THE SHEPHERDS**           | MEDIUM      | 6+ SURVIVORS  | 90 MINUTES  | 1R, 2R, 3V, 4V, 5R, 9V             | [`quest-03.md`](quests/quest-03.md) |
|   4 | **FAMINE**                  | MEDIUM      | 6 SURVIVORS   | VARIABLE    | 1R, 2R, 3R, 5R, 6R, 8R             | [`quest-04.md`](quests/quest-04.md) |
|   5 | **THE COMMANDRY**           | MEDIUM      | 6+ SURVIVORS  | 120 MINUTES | 4R, 5R, 6R, 7R, 8R, 9R             | [`quest-05.md`](quests/quest-05.md) |
|   6 | **IN CALIGINE ABDITUS**     | MEDIUM      | 6+ SURVIVORS  | 120 MINUTES | 2R, 3R, 5R, 6R, 8R, 9V             | [`quest-06.md`](quests/quest-06.md) |
|   7 | **DEAD TRAIL**              | MEDIUM      | 6+ SURVIVORS  | 150 MINUTES | 1R, 2R, 3V, 4R, 5V, 6V             | [`quest-07.md`](quests/quest-07.md) |
|   8 | **THE EVIL TEMPLE**         | HARD        | 6+ SURVIVORS  | 120 MINUTES | 1V, 2R, 4R, 5R, 8R, 9V             | [`quest-08.md`](quests/quest-08.md) |
|   9 | **THE HELLHOLE**            | HARD        | 6+ SURVIVORS  | 150 MINUTES | 1V, 2R, 6V, 7R, 8V, 9R             | [`quest-09.md`](quests/quest-09.md) |
|  10 | **TRIAL BY FIRE**           | HARD        | 6+ SURVIVORS  | 180 MINUTES | 1V, 2R, 3R, 4V, 5R, 6R, 7R, 8V, 9V | [`quest-10.md`](quests/quest-10.md) |

## Como regenerar

```bash
python3 scripts/extract-rulebook.py
```
