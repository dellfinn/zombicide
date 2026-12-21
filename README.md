# Vigília de Cinzas

Jogo cooperativo de sobrevivência medieval em desenvolvimento para navegador. Na missão **Farol da Vila**, conduza seu grupo pelas ruas, acenda o farol e alcance a saída enquanto os zumbis chegam pelos portais.

[![Mesa 3D na segunda rodada de Farol da Vila. Um rastro luminoso liga os dois portais que receberam reforços.](docs/ambientacao/onda.jpg)](docs/ambientacao/onda.jpg)

_Segunda rodada de Farol da Vila. O rastro entre os portais mostra onde surgiram reforços._

[Ver e baixar as quatro capturas](docs/ambientacao/README.md) · [Rodar localmente](#rodar-localmente) · [Arquitetura](#arquitetura) · [Contribuir](CONTRIBUTING.md)

## A mesa em jogo

Observe o cômodo de Clovis no canto superior esquerdo. Quando ele abre a porta, a luz alcança o piso e a mesa. A sala ao lado continua na penumbra.

|                                                                 Porta fechada                                                                  |                                                            Porta aberta                                                            |
| :--------------------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------: |
| [![Clovis junto à porta fechada, com a sala escura e a rua iluminada](docs/ambientacao/porta-fechada.jpg)](docs/ambientacao/porta-fechada.jpg) | [![A luz ilumina a sala de Clovis após a abertura da porta](docs/ambientacao/porta-aberta.jpg)](docs/ambientacao/porta-aberta.jpg) |

**Equipamento e combate.** Os itens encontrados ficam na mochila até serem equipados. A miniatura mostra os equipamentos compatíveis nas mãos. Ao eliminar um inimigo, o XP ganho aparece sobre a posição dele.

[![Clovis elimina um Lerdo com a espada curta. Os dados mostram 5 e 2 e o grupo vê o ganho de 1 XP.](docs/ambientacao/combate-xp.jpg)](docs/ambientacao/combate-xp.jpg)

_Captura de combate anterior ao ajuste de penumbra._

## Rodar localmente

Com Node.js 24 e npm 11, instale as dependências e inicie o jogo na raiz do repositório.

```sh
npm ci
npm run dev
```

1. Abra [a tela inicial](http://localhost:5173/) e escolha os sobreviventes.
2. Selecione **Missão 1 · Farol da Vila** para ver o cenário das capturas. Para aprender os controles, comece pela **Missão 0 · Portão da Vigília**.
3. Escolha a dificuldade e clique em **Iniciar Partida Solo**. Para retomar uma partida salva, use **Continuar Partida** no mesmo navegador.

Para testar o lobby, abra [a sala ponte](http://localhost:5173/?sala=ponte) em duas abas. O código identifica a sala sem autenticação. Use o lobby em ambiente de teste.

## Estado atual

- **Modo solo.** O seletor reúne 11 missões, de 0 a 10. A mesa permite mover sobreviventes, buscar e equipar itens, abrir portas, combater e acompanhar as ondas de zumbis.
- **Cenário 3D.** A névoa, as luzes e os portais acompanham a mesa. A distribuição de muralhas, mesas, barris, caixas e escombros cobre as quatro faces usadas em Farol da Vila.
- **Em desenvolvimento.** Ainda faltam a compra de cartas ao abrir prédios no modo solo, os objetos de cenário nas demais faces e a sincronização completa da partida 3D entre jogadores.

## Arquitetura

| Módulo                             | Responsabilidade                                                                                                                                                                           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Web](apps/web/README.md)          | React e Vite. A mesa usa Three.js e React Three Fiber para exibir o mapa, as miniaturas e os [efeitos visuais](apps/web/src/visual/effects/README.md).                                     |
| [Servidor](apps/server/README.md)  | Node.js e Socket.IO para conexões, isolamento de salas e distribuição de estado.                                                                                                           |
| [Motor](packages/engine/README.md) | Regras em TypeScript para turnos, movimento, combate, inventário e limites de peças.                                                                                                       |
| [Plano](docs/README.md)            | Inventário de referência, lacunas e [casos de uso](docs/casos.md).                                                                                                                         |
| [Ferramentas 3D](tools/README.md)  | [Kit Blender compartilhado](tools/blender-kit/README.md) (paleta, materiais PBR, AO, exportação `.glb` e comparação visual) e [referências de objetivos](references/objectives/README.md). |

O modo solo executa as regras no navegador e salva o progresso localmente. Para as salas, o proxy do Vite encaminha `/socket.io` à porta 3001. Em produção, sirva `apps/web/dist` por HTTPS e encaminhe essa rota com suporte a WebSocket.

**Contratos invariantes:**

- **Servidor autoritativo:** o frontend envia apenas intenções com identificador único de comando e revisão esperada; combate, sorteios e regras definitivas não são decididos no cliente em salas multiplayer.
- **Domínio puro:** `packages/engine/` não depende de DOM, React, Three.js ou Socket.IO.
- **Unicidade de recursos:** totais de cartas (pilha + mãos + equipados + descarte) e de miniaturas (campo + reserva por tipo) são preservados em toda transição.
- **Referências visuais:** alterações no tabuleiro, personagens, arredores ou objetivos devem seguir as referências reais em `references/` (meta ≥ 90% de fidelidade para selos SVG no piso).

## Verificação

`npm test` (ou `node --test <arquivos.test.ts>`) cobre o motor, a comunicação e o estado visual da mesa. `npm run build` verifica os tipos e gera a aplicação, e `npm run check` valida `oxlint` + `oxfmt`. Com o servidor de desenvolvimento ativo e Chromium instalado, rode `npx playwright test`.

Para liberar em produção, valide: partida sincronizada em dois navegadores (incluindo reconexão e isolamento de salas), retomada de estado salvo após reinício do servidor, `docker compose up --build --wait` com `/health` respondendo e `BASE_URL=http://localhost:3030 npx playwright test`.

## Mesa em container

```sh
docker compose up --build --wait
curl -fsS http://localhost:3030/health
```

Abra [a mesa solo](http://localhost:3030/) ou [a sala de teste](http://localhost:3030/?sala=ponte). O mesmo processo Node serve o frontend compilado e o Socket.IO. A porta fica limitada à máquina local. Para parar, rode `docker compose down`. A imagem final roda com o usuário node. O build valida tipos e testes antes de copiar o frontend.

## Colaboração

Veja [CONTRIBUTING.md](CONTRIBUTING.md) e [AGENTS.md](AGENTS.md). GitHub Actions monta e testa o container em cada push ou pull request. Para publicar a main local com GitHub CLI autenticado em uma conta com permissão, execute `./scripts/publicar.sh`. O destino público fixo é dellfinn/zombicide. O script recusa outro origin e nunca força o envio.

O argumento opcional de `./scripts/publicar.sh USUARIO` envia convite de escrita após o push e lista os convites pendentes. Use apenas com o nome confirmado pelo proprietário.

Em redes com certificado corporativo, use um segredo do BuildKit para fornecer a cadeia de confiança. No Linux, os comandos abaixo usam o arquivo de certificados confiáveis do sistema.

```sh
docker build --secret id=ca,src=/etc/ssl/certs/ca-certificates.crt -t vigilia-mesa .
docker compose -p vigilia up --no-build --wait
```

[Montador local de mapas](http://localhost:3030/mapas.html) disponível com Docker. Em desenvolvimento use http://localhost:5173/mapas.html. Consulte o [guia de peças](apps/web/README.md).

## Desenvolvimento em equipe

[Guia para agentes (AGENTS.md)](AGENTS.md) · [Pipeline 3D Image-to-3D & Prompts](tools/blender-characters/PROMPTS_IMAGE_TO_3D.md) · [Geração 3D em Lote no Google Colab (L4/A100)](tools/blender-characters/colab/README.md)
