# Referências Visuais — Objetivos e Marcadores de Missão

Direção visual unificada com o círculo rúnico de **Spawn de Zumbi** (círculo arcano translúcido projetado no piso de pedra com 4 pontas cardeais, runas luminosas e brasas/faíscas ascendentes).

## Inventário Completo de Objetivos no Engine

| Categoria | Identificador no Engine | Quests / Uso | Referência Visual | Direção de Design |
| --- | --- | --- | --- | --- |
| **Objetivo Padrão / Oculto** | `ObjectiveTokenColor = 'red'` ou `hiddenColor: true` | Quests 0–10 (+5 XP, pode esconder cor ou disparar regras) | `ref-objectives-red-blue-green.jpg` (esq.) | Selo de cera carmesim com `X` em relevo cercado por círculo rúnico vermelho-rubi (`#f06256`) e faíscas quentes |
| **Objetivo Chave Azul** | `ObjectiveTokenColor = 'blue'` (revelado) | Quests 0, 1, 2, 5, 6, 7, 10 (destrava Porta Azul / dispara Necromante na Q1) | `ref-objectives-red-blue-green.jpg` (centro) | Escudo medieval azul-safira com chave em relevo cercado por círculo rúnico ciano/azul (`#4ea3ff`) e faíscas azuis |
| **Objetivo Chave Verde** | `ObjectiveTokenColor = 'green'` (revelado) | Quests 0, 2, 5, 6, 7, 10 (destrava Porta Verde e ativa Spawn Verde) | `ref-objectives-red-blue-green.jpg` (dir.) | Coroa e gema losangular esmeralda cercadas por círculo rúnico verde (`#4ade80`) e faíscas jade |
| **Zona de Saída / Fuga** | `variant = 'exit'` (`exitZoneId !== null`) | Quests 0, 5, 6, 7 (substitui o letreiro `EXIT>`) | `ref-objective-exit-zone.jpg` | Portal em arco com chevrons de evacuação em dourado-marfim (`#f4c862`) projetado no piso com brasas douradas |
| **Cofre / Vault Amarelo** | `VaultColor = 'yellow'` | Quests 0–10 (acesso a artefatos e objetivo final na Quest 4) | `ref-objectives-vaults.jpg` (esq.) | Alçapão de madeira e ferro embutido na pedra com anel rúnico âmbar-dourado (`#f5b942`) e faíscas douradas |
| **Cofre / Vault Violeta** | `VaultColor = 'violet'` | Quests 1, 2, 3, 5, 6, 7, 8, 10 (armas/relíquias de Vault) | `ref-objectives-vaults.jpg` (dir.) | Alçapão de pedra escura ornamentada com fecho arcano e anel rúnico ametista (`#c084fc`) com faíscas violeta |
| **O Livro Negro (Especial)** | `id = 'q2-black-book'` (`label: 'The Black Book'`) | Quest 2 (*The Black Book*) | `ref-objectives-black-book-beacon.jpg` (esq.) | Grimório medieval com fechos de ferro levitando sobre círculo ocultista carmesim-dourado e névoa escura |
| **Farol de Vigília** | `variant = 'beacon'` (`beacon_and_exit` / `hold_beacons`) | Modo legado de Faróis (apagado vs. aceso) | `ref-objectives-black-book-beacon.jpg` (dir.) | Braseiro de ferro forjado com chama sagrada âmbar sobre círculo rúnico concêntrico dourado |

## Padrão Técnico Sugerido para Implementação 3D (`apps/web/src/visual/effects/`)
- **Base no piso:** reutilizar a mesma família de shader/textura emissiva do círculo rúnico de spawn (`AdditiveBlending`, `depthWrite: false`, rotação lenta sutil + pulso suave em hover ou quando o herói está na zona).
- **Partículas:** mini-emissor leve de 8–14 faíscas ascendentes na cor do objetivo (baixo custo em instanced/Points).
- **Peça central:** relevo baixo ou prop 3D estilizado (selo, escudo-chave, coroa, alçapão, grimório flutuante ou braseiro) para leitura imediata em câmera isométrica sem poluir o tabuleiro nem competir com as miniaturas dos sobreviventes.
