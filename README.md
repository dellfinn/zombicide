# Vigília de Cinzas

Protótipo cooperativo medieval para navegador. Explore a montagem parcial das missões 0–4, inspecione fichas e experimente uma sala com até quatro conexões. Ainda não há missão completa.

## Rodar

Com Node 24 e npm 11, na raiz

```sh
npm ci
npm run dev
```

Abra http://localhost:5173/?sala=ponte em duas abas. Use o mesmo código para compartilhar cartas distribuídas e ordem de turno. O mapa e a seleção são locais. Cada aba é um jogador novo. Sair devolve as cartas e a última saída apaga a sala. O código identifica a sala sem autenticação.

## Arquitetura

| Módulo | Responsabilidade |
|---|---|
| [Web](apps/web/README.md) | React, Vite e Canvas 2D para as faces. Protótipo 3D separado em Three.js. |
| [Servidor](apps/server/README.md) | Node e Socket.IO. Identidade da conexão, isolamento e envio do estado. |
| [Motor](packages/engine/README.md) | TypeScript. Transições de estado e limites físicos. |
| [Plano](docs/README.md) | Inventário de referência, lacunas e [14 cartões](docs/casos.md). |

O cliente envia intenção e revisão. O servidor valida a conexão e chama o motor. Uma alteração válida incrementa a revisão e gera um estado para a sala. O proxy Vite encaminha /socket.io à porta 3001. Em produção, servir apps/web/dist por HTTPS e encaminhar essa rota com suporte a WebSocket. O servidor atual mantém as mãos visíveis no protocolo e o estado em memória. Usar em ambiente de teste.

## Incrementos

1. Validar câmera, zonas, fichas e cartas. A cena usa geometria procedural e retratos SVG.
2. Unificar a cena local e a partida. Mover mapa, posições e personagens para o motor. Renderizar peças com base no estado da sala.
3. Implementar deslocamento, visão, combate e comportamento dos inimigos, com testes determinísticos.
4. Completar uma missão, salvar revisões em PostgreSQL com Prisma e restaurar assentos por sessão. Adiar física de dados e áudio até validar o ciclo completo.

## Verificação

`npm test` cobre o motor e a comunicação. `npm run build` verifica os tipos e gera a aplicação. Com o servidor de desenvolvimento ativo e Chromium instalado, rode `npx playwright test`.

## Mesa em container

```sh
docker compose up --build --wait
curl -fsS http://localhost:3030/health
```

Abra http://localhost:3030/?sala=ponte. O mesmo processo Node serve o frontend compilado e o Socket.IO. A porta fica limitada à máquina local. Para parar, rode `docker compose down`. A imagem final roda com o usuário node. O build valida tipos e testes antes de copiar o frontend.

## Colaboração

Veja [CONTRIBUTING.md](CONTRIBUTING.md) e [AGENTS.md](AGENTS.md). GitHub Actions monta e testa o container em cada push ou pull request. Para publicar a main local com GitHub CLI autenticado em uma conta com permissão, execute `./scripts/publicar.sh`. O destino público fixo é dellfinn/zombicide. O script recusa outro origin e nunca força o envio.

![Captura da mesa](docs/missoes.png)

O argumento opcional de `./scripts/publicar.sh USUARIO` envia convite de escrita após o push e lista os convites pendentes. Use apenas com o nome confirmado pelo proprietário.

Em redes com certificado corporativo, o build aceita uma cadeia de confiança via segredo BuildKit. Exemplo para Linux com o arquivo de CAs do sistema já configurado e confiável

```sh
docker build --secret id=ca,src=/etc/ssl/certs/ca-certificates.crt -t vigilia-mesa .
docker compose -p vigilia up --no-build --wait
```

[Montador local de mapas](http://localhost:3030/mapas.html) disponível com Docker. Em desenvolvimento use http://localhost:5173/mapas.html. Consulte o [guia de peças](apps/web/README.md).

## Desenvolvimento em equipe

[Prompt mestre para colaboradores e agentes](docs/MASTER_PROMPT.md)
