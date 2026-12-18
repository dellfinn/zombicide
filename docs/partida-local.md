# Partida local e distribuição de sobreviventes

Na **Mesa 3D**, abra **Configurar partida local**. Escolha 1–4 jogadores e, para cada sobrevivente, selecione seu controlador ou deixe-o de fora. Cada jogador precisa de pelo menos um sobrevivente. Exemplos: uma pessoa controla os seis; duas pessoas dividem quatro em 3+1 ou 2+2; três pessoas dividem em 2+1+1.

Não há login nem conexão de sala no modo local. Os participantes revezam no mesmo aparelho; o turno de uma pessoa permite alternar entre os seus sobreviventes. Cada sobrevivente mantém posição, ações, inventário e experiência próprios. Encerrar o turno passa o controle à próxima pessoa. No fim da rodada, o grupo recupera ações e a horda é ativada. A partida local começa de novo ao trocar de cenário ou atualizar a página.

## Conteúdo do protótipo

- A equipe local usa Clovis, Nelly, Samson, Ann, Baldric e Silas. O equipamento inicial é uma seleção do protótipo, não uma reprodução da distribuição de cartas do jogo físico.
- Habilidades azuis implementadas: dado adicional de Clovis no corpo a corpo; movimento extra de Nelly; ataque mágico gratuito de Baldric; modificador por dado de Silas à distância. A ficha marca Pele de Ferro de Samson e Sede de Sangue de Ann como referência, não como regras automáticas. Encantamentos e escolhas de habilidades laranja/vermelha não foram implementados.
- Fonte: [Manual de Black Plague, pp. 19 e 51–54](https://www.zombicide.com/dl/rulebook-black-plague-pt-br.pdf).
- O Lobby Multiplayer continua separado. A configuração de vários sobreviventes por jogador nesta entrega é local, não sincronizada entre dispositivos. Não publicar texturas oficiais do tabuleiro no GitHub sem autorização do titular. Consulte [referências do mapa](../references/map/README.md).

## Testes

- `node --import tsx --test apps/web/src/tests/localParty.test.ts apps/web/src/tests/gameTableBootstrap.test.ts`
- `npx playwright test tests/solo-party.spec.ts`, com a mesa disponível.
