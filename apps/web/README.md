# Mesa web

- `src/main.tsx` coordena as telas (`solo_setup`, `table3d`, `lobby` e `legacy2d`) sincronizadas com a URL do navegador via `src/navigation.ts` (History API + `popstate` + restauração automática da partida solo salva ao recarregar).
- Rotas canônicas suportadas: `/` (Home / Single Player), `/partida/solo/cenario/:n/rodada/:r` (Mesa 3D Solo), `/partida/sala/:codigo/cenario/:n/rodada/:r` (Mesa 3D Multiplayer), `/multiplayer` ou `/multiplayer/sala/:codigo` (Lobby Multiplayer, preservando compatibilidade com `/?sala=:codigo`) e `/acervo/cenario/:n` (Acervo 2D, preservando `?referencias=base`).
- `src/Mission.tsx` é a mesa atual em Canvas 2D. Board.tsx e maps.ts são o protótipo 3D anterior.
- `src/Portrait.tsx` contém os retratos vetoriais. `src/style.css` organiza cabeçalho, tabuleiro e ficha.
- `src/useRoom.ts` trata o Socket.IO. Abra duas abas com o mesmo `?sala=teste` ou `/multiplayer/sala/TESTE` para verificar distribuição de cartas, compra e troca de turno. O servidor valida ações.
- Execute `npm run build -w @vigilia/web` na raiz para checar tipos e gerar a versão de produção.

## PWA e acesso em tablet (Android / Chrome na rede local)

- O aplicativo expõe `public/manifest.webmanifest`, ícones em `public/icons/` (`192x192`, `512x512`, `maskable 512x512` e `apple-touch-icon 180x180`) e service worker em `public/sw.js` registrado via `src/pwa/registerPwa.ts`.
- O service worker nunca intercepta `/socket.io`, `/health`, `/__debug`, `/__dev_log` nem rotas internas do Vite; assets com hash (`/assets/`, `/draco/`, `/icons/`, `/manifest.webmanifest`) usam _cache-first_ e navegações/modelos/mídia usam _network-first_ com fallback de cache.
- Para abrir no tablet na mesma rede Wi-Fi, descubra o IP do Mac (`ipconfig getifaddr en0`) e acesse `http://<IP-DO-MAC>:5173` (com `npm run dev`, que já escuta em `0.0.0.0` e faz proxy de `/socket.io`) ou `http://<IP-DO-MAC>:3000` (com `npm run build && npm start`).
- Como o Chrome no Android exige contexto seguro para registrar Service Worker e liberar a instalação do PWA, em HTTP na rede local é necessário usar HTTPS ou adicionar `http://<IP-DO-MAC>:5173` (ou `:3000`) em `chrome://flags/#unsafely-treat-insecure-origin-as-secure` no tablet e reiniciar o Chrome.

## Áudio da mesa 3D

O áudio começa desligado; use **Ativar áudio** e o controle de volume na mesa. A música acompanha a presença de inimigos, saúde crítica, combate e o resultado efetivo da missão. A aba em segundo plano pausa a reprodução. O som é local à aba, não altera nem sincroniza o estado da partida.

Exploração, tensão, combate e perigo crítico têm listas de músicas: ao terminar uma faixa, começa a próxima da mesma situação; ao trocar de situação, a faixa muda suavemente. Os efeitos de passos, portas, busca, ataques, impacto, progressão, turno e criaturas também alternam entre gravações, somente quando o acontecimento correspondente é confirmado.

Necromantes e abominações vivos no estado da partida selecionam faixas próprias. A prioridade é resultado da missão, situação crítica, abominação, necromante, combate, tensão e exploração; a troca usa crossfade, não stems sincronizados nem loops garantidamente sem emenda. As duas faixas são gravações licenciadas de terceiros, não composições originais para o projeto.

Os efeitos correspondem a movimentos, portas, buscas, equipamento, ataques, dano a inimigos ou sobreviventes, eliminações, XP, progressão, ativação de faróis, encerramento de turno, ativações de horda e reforços confirmados pelo motor solo. Equipamento alterna quatro gravações de tecido e metal do RPG Sound Pack, inclusive quando uma busca acrescenta um item ao inventário; ferimento e eliminação de sobrevivente reutilizam impactos genéricos já creditados. Espada curta, machado, adaga, arco longo e besta têm três variações próprias; golpes improvisados usam o efeito corpo a corpo genérico. Ruído e materiais de superfície ainda não têm efeitos próprios. Resultados de missão só soam se o estado realmente mudar para vitória ou derrota. A trilha de combate permanece por oito segundos após um ataque ou ativação não vazia da horda, exceto quando há perigo crítico ou resultado de missão.

O áudio ignora comandos recusados e revisões já processadas. Há limite de oito vozes simultâneas e duas por efeito; efeitos críticos podem interromper os menos prioritários e reduzem suavemente a música enquanto estiverem ativos. Ainda não há stems sincronizados, ambiências por local ou as gravações originais do inventário de produção.

Para testar o mapeamento: `npm test -w @vigilia/web` (também incluído em `npm test` na raiz). Com `npm run dev` ativo, teste os arquivos, os controles e a reprodução integrada no navegador com `npx playwright test tests/audio.spec.ts`.

### Créditos de áudio

- Efeitos de passos, porta, carta e turno: [RPG Audio, Kenney](https://kenney.nl/assets/rpg-audio), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Demais efeitos: [RPG Sound Pack, artisticdude](https://opengameart.org/content/rpg-sound-pack), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Ataques de espada, machado, adaga, arco e besta: [Medieval sound effects - Weapon Textures, StillNorthMedia](https://opengameart.org/content/medieval-sound-effects-weapon-textures), [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Trechos recortados, reamostrados e com fades curtos; volume de espada e besta ajustado.
- Necromancia: [Eternal Terror](https://opengameart.org/content/dark-horror-ambient-piano-choir), SOUND AIRYLUVS by ISAo ([airyluvs.com](https://airyluvs.com/)), [OGA-BY 3.0](https://static.opengameart.org/OGA-BY-3.0.txt), sem alterações.
- Abominação: [Mary Only Knows](https://opengameart.org/content/final-boss-appearance-dark-fantasy), SOUND AIRYLUVS by ISAo ([airyluvs.com](https://airyluvs.com/)), [OGA-BY 3.0](https://static.opengameart.org/OGA-BY-3.0.txt), sem alterações.
- Exploração: [Step Back, Dan Knoflicek](https://opengameart.org/content/step-back), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), sem alterações.
- Tensão: [Dark Bishop, ARoachIFoundOnMyPillow](https://opengameart.org/content/dark-bishop), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Exploração: [Whispers in the Fog, Ruhinre](https://opengameart.org/content/whispers-in-the-fog), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Tensão: [The Wraiths of Winter, HitCtrl](https://opengameart.org/content/fantasy-music-the-wraiths-of-winter), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), sem alterações.
- Combate: [Orchestral Battle Music, Lisboa](https://opengameart.org/content/orchestral-battle-music-0), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), sem alterações.
- Perigo crítico: [Dark Descent, Matthew Pablo](https://opengameart.org/content/dark-descent), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), sem alterações.
- Combate e vitória: [Duel with the Angel Slayer e Victory and Respite, SketchyLogic](https://opengameart.org/content/war-of-the-arcane-18-rpg-tracks), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), sem alterações.
- Derrota: [The Fallen, composto por Jonathan Shaw (www.jshaw.co.uk)](https://opengameart.org/content/the-fallen-rpg-orchestral-essentials-defeated-music), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), sem alterações.
- Menu Principal: [The Dark Amulet - Dark Mage Theme](https://opengameart.org/content/the-dark-amulet-dark-mage-theme) e [Soliloquy](https://opengameart.org/content/soliloquy), Matthew Pablo, [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/), sem alterações; [Tragic ambient main menu, brandon75689 (HaelDB)](https://opengameart.org/content/tragic-ambient-main-menu) e [Fantasy Choir 3, César da Rocha (cesisco)](https://opengameart.org/content/fantasy-choir-3-orchestral-pieces), [CC0](https://creativecommons.org/publicdomain/zero/1.0/), sem alterações.

## Montagem do mapa

As posições nas missões 0 a 4 seguem as matrizes das páginas 39–43 do manual. Cada face ocupa 1200 px de lado na exportação. A nitidez usa convolução leve no navegador. A ampliação não recupera detalhes perdidos. As lacunas ficam transparentes no PNG. No conjunto versionado, as duas peças da missão 0 estão ausentes e cinco da missão 4 estão disponíveis. O jogo abre na missão 4. Os marcadores e zonas jogáveis ainda estão pendentes.

Importar faces aceita arquivos quadrados JPG, PNG ou WebP como 8R.png. Para uma face ausente, forneça a orientação do diagrama. Para substituir um recorte mantenha a orientação da referência. Os arquivos ficam apenas na aba.

Collection.tsx exibe seis dados locais em SVG e um catálogo físico separado do baralho experimental do servidor. O acervo reconhece E01–E71 e Z01–Z54 pelo nome do arquivo. Os códigos E seguem a ordem local do inventário da página 4. Confira as [fontes](../../docs/fontes.md).

Para C06, separar a peça física das zonas internas. Transformar portas, paredes e conectores junto com a peça. Ligar apenas conectores opostos coincidentes. Testar quatro rotações, troca de face e paredes entre módulos. O protótipo atual usa uma zona por peça.

### Montador independente · C01

Abra /mapas.html no servidor local. Importe de uma a nove imagens quadradas próprias, configure as colunas e gire ou troque peças adjacentes. Avançar na última posição troca com a primeira. A exportação PNG mantém até 1536 pixels por peça. Os arquivos ficam na aba. A mesa Three.js ainda não importa o PNG.

O [manual consultado](https://tablegames.com.br/wp-content/uploads/2017/10/zombicide_black_plague_manual_table_games.pdf) identifica as faces das peças por número e sufixo. Lista para conferência de inventário, sem indicar posição ou orientação

| Missão | Peças                  |
| ------ | ---------------------- |
| 0      | 4V, 9R                 |
| 1      | 1V, 2R, 8V, 9V         |
| 2      | 4V, 5R, 7V, 8R         |
| 3      | 1R, 2R, 3V, 4V, 5R, 9V |
| 4      | 1R, 2R, 3R, 5R, 6R, 8R |

Para o C01, siga o [guia de comparação visual](../../references/map/README.md). A cena procedural atual é provisória e ainda usa uma zona por peça.

O acervo também mostra as referências em references/characters para inspeção. As fichas e a imagem de evento ficam separadas dos 125 registros.

A busca de Collection.tsx usa cardNames.json com ID e par de nomes PT e EN. A fonte é docs/cartas.csv (ID, Carta ou categoria, Nome ou categoria em inglês). Mantenha os mesmos 125 IDs ao atualizar a lista. A pesquisa ignora capitalização e acentos. As entradas usam categorias traduzidas. O catálogo de expansões fica separado.

Para completar visualmente as missões 0–4 em desenvolvimento local, use o [acervo opcional](../../references/map/README.md#referências-completas-usadas-apenas-localmente), fora do build e da distribuição. O modo `?referencias=base` mostra somente as referências versionadas e quaisquer arquivos importados naquela aba.

### Controles solo

A barra de ações acompanha a vez indicada no topo, mesmo ao inspecionar outra ficha. Selecione **Mover** antes do destino. Para atacar, selecione o inimigo e **Atacar**, ou **Atacar** e o alvo. **Porta** usa a porta adjacente ou pede a escolha quando há várias. **Buscar** compra equipamento em uma construção livre uma vez por turno. A horda age depois do último sobrevivente e o aviso mostra os pontos de vida perdidos.
