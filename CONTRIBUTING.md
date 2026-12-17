# Trabalhar em dupla

1. Escolha um cartão em [casos](docs/casos.md) e registre o responsável na issue. Comece pelo cenário compartilhado de C05 e pela definição de conexões em C06.
2. Crie uma branch curta, por exemplo `git switch -c c06-portoes`. Leia o README do módulo. Para uma regra nova, descreva o estado inicial, a ação e o estado esperado antes de implementar.
3. Altere o motor primeiro, o protocolo depois e por último a interface. A cena só projeta dados. Registre qualquer mudança de contrato no README correspondente.
4. Execute `npm test`, `npm run build` e os testes do navegador indicados na raiz. Envie um pull request pequeno com o ID do cartão, os resultados e uma captura se houver mudança visual.
5. O segundo colaborador revisa o contrato, as condições de erro e o aceite do cartão. Marque como concluído após integrar à main.

Use apenas recursos visuais próprios ou autorizados para publicação. Não inclua credenciais, arquivos .env ou PDFs comerciais no Git.

## Automatizar cartões

Confira os títulos com `node scripts/cartoes.mjs`. Após publicar o repositório, o mantenedor pode executar `node scripts/cartoes.mjs --publicar` para criar as issues em dellfinn/vigilia-de-cinzas. O script ignora IDs encontrados nos títulos das mil issues mais recentes, inclusive encerradas. Preserve o prefixo entre colchetes.
