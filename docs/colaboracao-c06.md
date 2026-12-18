# Kaique · C06 · Movimento e portões

A primeira entrega é conseguir mover uma peça entre duas zonas em um teste do motor, inclusive quando existe um portão no caminho.

## Onde trabalhar

Crie a branch `feat/c06-movimento` a partir da main atualizada. Trabalhe em `packages/engine/`. Arquivos sugeridos para a entrega incluem `movement.ts` e `movement.test.ts`. Confira se o comando de testes do pacote inclui o arquivo novo. Atualize o README do motor com o contrato.

O catálogo bilíngue e a busca ficam com a outra frente. Para evitar conflitos, deixe fora deste PR `apps/web/`, `docs/cartas.*`, `docs/galeria.csv`, `references/` e `tests/mesa.spec.ts`. Use um mapa pequeno de teste em memória. As imagens e a interface podem evoluir em paralelo.

## Entregas em ordem

- [ ] Escrever os testes primeiro. Usar três zonas com uma passagem livre, um portão fechado e uma parede.
- [ ] Representar zonas por ID e conexões entre elas. Uma peça física de mapa pode conter várias zonas.
- [ ] Listar destinos acessíveis. Recusar destino inexistente, zona não adjacente e passagem bloqueada sem consumir ação.
- [ ] Abrir o portão em ambos os sentidos. A parede continua bloqueando movimento e visão.
- [ ] Integrar as ações ao motor. Validar turno, saldo de ações e revisão antes de aplicar mudanças. Cada comando aceito incrementa a revisão uma vez. Uma recusa preserva o estado.
- [ ] Rodar `npm test` e `npm run build` na raiz. Abrir PR para main com o exemplo de estado antes e depois e os comandos para reproduzir o teste.

## Como validar

Comece em A. Mova para B pela passagem livre. Tente avançar para C com o portão fechado e confira que posição, saldo e revisão permanecem iguais. Abra o portão B–C e valide a passagem nos dois sentidos. A parede A–C continua bloqueada.

Referências do projeto em [C06](casos.md) e [motor](../packages/engine/README.md).
