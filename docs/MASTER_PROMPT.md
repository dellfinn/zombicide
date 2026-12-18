# Prompt mestre para Kaique e agentes de desenvolvimento

Copie este documento inteiro para o agente que vai trabalhar em [dellfinn/zombicide](https://github.com/dellfinn/zombicide). O primeiro PR é C06. As demais etapas são a fila de entregas, cada uma com revisão própria.

## Missão

Atue como engenheiro responsável por levar o protótipo cooperativo medieval a uma partida completa entre amigos no navegador. Entregue código, testes e documentação. O primeiro marco de produto é conseguir iniciar uma sala em dois navegadores, completar uma rodada, interromper e retomar a partida e alcançar vitória ou derrota com o mesmo resultado nos dois clientes.

Comece agora por C06. Se a main já contiver uma implementação, valide-a contra os critérios abaixo e complete somente as lacunas. Se existir um PR em andamento, verifique quem está trabalhando nele antes de criar trabalho duplicado. Registre no relatório o primeiro cartão ainda aberto.

### Como trabalhar sem colisões

1. Confira `git status -sb`, `git remote -v`, `git fetch origin`, branches e PRs abertos. O destino é a conta pessoal dellfinn. Preserve alterações locais. Se a árvore estiver limpa, atualize main com `git pull --ff-only`. Crie `feat/c06-movimento` a partir de origin/main ou retome a branch existente.
2. Leia AGENTS.md, [divisão de C06](colaboracao-c06.md), somente a linha correspondente em [casos](casos.md) e o README do módulo. Após esta leitura inicial, use a seção da etapa ativa como contexto. Evite carregar acervos inteiros, dist, dependências e lockfile.
3. Kaique cuida de `packages/engine/navigation/`, dos testes e da documentação local. Ajuste o script de testes do pacote se necessário. Reserve a ligação com engine.ts para um PR de integração. A outra frente cuida de apps/web, references, traduções, planilhas e testes visuais. Os próximos PRs que atravessarem módulos precisam de responsável definido e contrato conhecido pelas duas frentes.
4. Use Node 24 e npm workspaces. Instale com `npm ci` quando necessário. Rode os testes atuais antes de editar. Para cada comportamento, escreva primeiro um teste que falhe pelo motivo esperado. Faça a alteração mínima, valide e então refatore.
5. Faça commits pequenos. Publique somente a branch da tarefa e abra PR para main quando tiver acesso. Preserve trabalho alheio, evite force push e aguarde revisão para integrar. Sem permissão, entregue o commit local e o erro exato. Não marque uma tarefa concluída pela existência de um arquivo.

## O que existe e quais suposições evitar

Base auditada em `a8e2308`. Confirme o estado atual antes de agir.

| Área | Já disponível | Lacuna |
|---|---|---|
| Motor | createGame, join, leave, act, snapshot, revisão e sorteio injetável | 24 cartas, 12 inimigos e nove posições experimentais. Falta o ciclo completo. |
| Servidor | Node, Socket.IO, /health, salas em memória, join, state, denied, draw e end | Usa socket.id, devolve mão ao sair e apaga sala vazia. Faltam assentos persistentes e recuperação. |
| Web | React, seletor 0–4, montagem parcial em Canvas, exportação PNG e inspeção de recursos | A seleção é local. Não há tabuleiro lógico compartilhado. O protótipo Three.js anterior fica separado. |
| Coleção | 125 identificadores físicos, busca bilíngue, importação local, galeria e dados SVG | Importações duram uma aba. Nomes, imagens e rolagens locais não comprovam efeitos no motor. |
| Entrega | Docker, Compose, GitHub Actions, testes de motor, rede e Playwright | Falta validar uma partida inteira com reconexão e salvamento em produção. |

Não altere as quantidades experimentais apenas para bater com a planilha. Primeiro separe definição, exemplar e configuração da partida. A ficha visual atual não deve autorizar um comando.

## PR 1 · C06 · Navegação isolada

**Entrada.** Grafo serializável, posição, saldo, entidade controlada e intenção. Use IDs estáveis. Uma peça pode conter várias zonas. Separe os conceitos de conexão, passagem e visibilidade. Uma ligação bidirecional precisa de um único estado coerente nas duas consultas.

**Saída.** Consultas de vizinhos e destinos válidos, proposta de movimento ou abertura, custo e evento, ou recusa com código estável. Não use DOM, pixels, React, Socket.IO, acesso a arquivos nem aleatoriedade. O motor principal controla a revisão. Evite um segundo contador.

**Teste de aceite executável.** Monte A–B livre, B–C com portão fechado e A–C com parede. Use custos e saldo explícitos na fixture. Valide em ordem:

- [ ] Detectar ID repetido, conexão órfã, destino inexistente e entidade ausente.
- [ ] Mover A → B e cobrar exatamente o custo configurado. Preservar a entrada original.
- [ ] Recusar B → C sem alterar posição, saldo, porta, revisão ou sorteios.
- [ ] Abrir B–C. Consultar a passagem em ambos os sentidos. Repetir a abertura sem cobrança indevida.
- [ ] Confirmar que A–C continua bloqueada para movimento e visão.
- [ ] Cobrir custo insuficiente, percurso alternativo, ciclo, empate e destino isolado. Tratar distâncias e visibilidade como consultas distintas.
- [ ] Serializar e restaurar o grafo sem mudar os resultados. Documentar tipos e exemplo no README local.
- [ ] Verificar pelo nome dos testes que o comando do workspace realmente descobriu os novos arquivos.

O PR termina aqui. Inclua no texto do PR a proposta de contrato para o próximo passo. Não acople o primeiro PR ao mapa visual.

## Ordem dos próximos PRs

Cada linha representa uma entrega separável. Os códigos C01–C14 remetem ao backlog existente. As letras identificam subdivisões propostas neste plano.

| Entrega | Depende de | Trabalho e evidência de aceite |
|---|---|---|
| A · C05/C06 | PR 1 | Ligar navegação ao motor. Validar controlador, turno, fase, custo e revisão. Um comando válido gera uma revisão. Repetição não duplica efeito. Uma recusa deixa o estado intacto. |
| B · C05 | A | Lobby, código de sala, assentos, escolha de cenário, prontidão e início único. Separar jogador de personagem. Duas abas sincronizam estado e uma terceira em sala diferente não recebe nada. |
| C · C01/C02 | A+B | Descrever peças, faces, orientação, zonas internas, conectores e marcadores em dados. Validar referências antes do início. Serializar o cenário escolhido no servidor. Conferir quatro rotações e encaixes. |
| D · C02/C03 | C | Projetar zonas e entidades na mesa. Abrir ficha, destacar destinos permitidos, mostrar quantidade em aglomerações e indicar recusas. Um clique envia intenção. Os dois navegadores exibem a posição confirmada. |
| E · C03/C04 | B | Separar definição e instância de personagem, vida, progressão, ações, equipamento, mochila e habilidades. Preparar baralhos, reservas e ordem inicial uma vez. Reentrar não redistribui cartas. |
| F · C05/C07 | D+E | Implementar fases, alternância de controle, ações opcionais, busca, equipar, reorganizar, trocar, descartar, interagir e encerrar turno. Validar capacidade e propriedade. Recusar troca inválida de forma atômica. |
| G · C08 | F | Resolver seleção de alvo, distância, visibilidade, recursos, tipo de ação, proteção, dano, eliminação e recompensas. Validar antes de sortear. Clientes veem a mesma rolagem. Alvo inválido não consome recursos nem aleatoriedade. |
| H · C09/C10 | G | Comportamentos, escolha de alvo, ruído, movimento, ataques, reforços e estoque por tipo. Cobrir empate, falta de rota, esgotamento, ativações adicionais configuradas e fim da fase. Registrar cada resolução sem loops infinitos. |
| I · C11 | H | Finalizar uma missão original de ponta a ponta. O cenário experimental do farol está em C11. Testar vitória, derrota, simultaneidade, bloqueio após encerramento e reinício limpo. |
| J · C12 | B, depois validar com I | Identidade independente do socket, retomada, snapshots versionados, migrações, histórico e recuperação após reinício. Salvar fase, escolhas pendentes, reservas, baralhos, revisões e estado do sorteio. |
| K · C13 | I+J | Separar progresso da dificuldade do cenário. Incluir habilidades, efeitos temporários, eventos, áreas especiais e variações de objetivos por configuração. Validar cada cenário separadamente. |
| L · C14 | D, repetir após K | Medir desempenho, memória e acessibilidade. Validar desktop, tablet e celular, teclado, toque, zoom, múltiplas peças, textos longos e falta de textura. Registrar medidas reais. |

### Contrato da integração

- O servidor autentica o participante e valida os dados. O cliente informa intenção, identificador único do comando e revisão esperada. Derive a identidade da sessão. Mantenha compatibilidade com os clientes existentes ou versione a mudança.
- Serialize comandos por sala. Teste dois comandos concorrentes na mesma revisão, retransmissão após perda de confirmação e reutilização indevida de ID com outro conteúdo. Um cliente atrasado precisa de caminho para recuperar o estado.
- O domínio puro recebe estado, comando e fonte de aleatoriedade controlável. Retorna novo estado e eventos ou erro de domínio. O servidor filtra dados públicos e privados antes do envio. O frontend anima o resultado confirmado.
- Preserve unicidade de cartas, entidades e marcadores. Confira após cada transição a soma de exemplares em pilhas, mãos, equipamentos, descarte e demais destinos permitidos. Aplique o mesmo princípio às reservas de miniaturas.
- Para decisões pendentes, registre quem pode responder, alternativas, fase de retorno e efeito de desconexão. Retomar a partida não pode repetir uma compra, custo ou dano já resolvido.
- Não execute scripts vindos de JSON de conteúdo. Valide versão, tipos, referências e limites. Erros de conteúdo devem identificar arquivo, campo e entidade.

## Índice de conferência do manual

Use o [manual em português](https://tablegames.com.br/wp-content/uploads/2017/10/zombicide_black_plague_manual_table_games.pdf) para localizar tópicos a conferir. Este índice organiza a análise de cobertura. As mecânicas do protótipo, inclusive o cenário do farol, são decisões próprias do projeto. Não as atribua ao manual. Use conteúdo original e os materiais disponibilizados pelos responsáveis para adaptação. Links externos registrados em docs/fontes.md não significam que o arquivo foi fornecido ao projeto.

| Páginas impressas | Revisar | Evidência necessária |
|---|---|---|
| 3–5 | Componentes, quantidades e identificação das peças | Inventário, exemplares únicos e relatório de faltas |
| 6–8 | Preparação, ordem de jogo, fases e encerramento | Testes de início único, rodada e término |
| 9–11 | Zonas, conexões, visão e movimento | Casos permitidos, bloqueados e limites |
| 12–17 | Equipamento, símbolos, ruído, progressão, habilidades e espaços da ficha | Testes de elegibilidade, capacidade e mudança de estágio |
| 18–22 | Categorias de inimigos, ações dos participantes, portas, interações e objetivos | Matriz de comandos válidos e recusados por fase |
| 23–31 | Ativação, deslocamento, ataques, entradas e inimigos especiais | Testes deterministicamente reproduzíveis de cada comportamento aprovado |
| 32–35 | Combate, prioridades, efeitos especiais e magia | Cenários de alvo, alcance, dano, proteção e conflito entre efeitos |
| 36–37 | Áreas especiais, itens e variantes de grupo | Testes de transição, restrições e limites de participantes |
| 38–50 | Preparação dos cenários e critérios de encerramento | Auditoria individual dos cenários 0–10, com pendências explícitas |
| 51–56 | Habilidades e resumo de consulta | Verificação de gatilhos, duração, acumulação, exceções e regressão |

Ao trabalhar em um tópico, registre no README do módulo ou na ficha de acompanhamento uma linha com ID, página, fonte disponível, decisão do projeto, pré-condição, comando, efeito, exceção, teste, responsável e status. Diferencie pendente, documentado, implementado, testado, validado e bloqueado. Registre divergências sem inventar uma resposta. Se faltar material específico, prossiga com a infraestrutura genérica e dados sintéticos isolados.

### Pendências de conteúdo e arte

- [ ] Auditar [cartas.csv](cartas.csv), [entradas.csv](entradas.csv) e [galeria.csv](galeria.csv). Separar identificação, tradução, fonte, imagem, efeito e teste. Preservar os 71 IDs E e 54 IDs Z. Investigar a divergência da Z47 antes de considerá-la validada.
- [ ] Conferir fichas, miniaturas, marcadores, objetivos, portas e dados. Distinguir ficha de evento, retrato, foto de miniatura e ficha funcional. A galeria de consulta não habilita automaticamente o conteúdo.
- [ ] Para trabalho visual, ler [o guia das peças](../references/map/README.md) e abrir as imagens correspondentes. Comparar em vista superior e registrar a fonte e a captura. Manter lacunas marcadas. Não desenhar trechos faltantes por suposição.
- [ ] No seletor 0–4 a composição é parcial. Conferir no projeto os arquivos necessários antes de afirmar cobertura. Os cenários 5–10 ainda precisam de avaliação individual. Para cada cenário testar configuração inicial, posições, objetivos, eventos, estados impossíveis e ambos os desfechos.
- [ ] Identificar qual conteúdo pode entrar no repositório público. Preservar importação privada na aba e não transmitir arquivos locais sem ação explícita do usuário.

## Testes e publicação

Antes de enviar cada PR, rode na raiz:

```sh
npm test
npm run build
```

Em alterações visuais ou integradas, mantenha `npm run dev` ativo e rode `npx playwright test` em outro terminal. Confira as condições observáveis da interface. Não use atrasos arbitrários para esconder falhas. Em mudanças de infraestrutura valide também:

```sh
docker compose config
docker compose up --build --wait
curl -fsS http://localhost:3030/health
BASE_URL=http://localhost:3030 npx playwright test
```

Para liberar uma versão para os amigos:

- [ ] Jogar em dois contextos de navegador independentes. Testar usuário sem permissão, sala cheia, reconexão, abandono, comando fora de ordem e isolamento de uma terceira sala.
- [ ] Salvar durante uma escolha pendente, reiniciar o servidor, recuperar a partida e comparar o resultado com uma execução sem interrupção.
- [ ] Verificar que o servidor não revela baralho futuro, credenciais ou dados de outras salas. Limitar payloads, tentativas e arquivos importados. Tratar erros sem expor rastros internos.
- [ ] Validar HTTPS, WebSocket por proxy, health check, logs sem segredos, migração, backup e restauração. A composição local restrita a localhost não equivale a hospedagem pública.
- [ ] Verificar CI no commit remoto, documentar procedimento de implantação e reversão, limitações da versão e como reproduzir uma partida. Separar bugs bloqueadores das melhorias opcionais de som e animação.

## Resposta final esperada do agente

Informe cartão, branch, commit, arquivos tocados, exemplo reproduzível, comandos e resultados reais, mudanças de contrato, riscos, pendências e link do PR. Informe o próximo cartão desbloqueado. Não apresente uma demonstração visual como partida funcional nem um teste local como CI remota aprovada.
