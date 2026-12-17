# Trabalhar em dupla

1. Escolha um cartão em [casos](docs/casos.md) e registre o responsável na issue. Comece pelo cenário compartilhado de C05 e pela definição de conexões em C06.
2. Crie uma branch curta, por exemplo `git switch -c c06-portoes`. Leia o README do módulo. Para uma regra nova, descreva o estado inicial, a ação e o estado esperado antes de implementar.
3. Altere o motor primeiro, o protocolo depois e por último a interface. A cena só projeta dados. Registre qualquer mudança de contrato no README correspondente.
4. Execute `npm test`, `npm run build` e os testes do navegador indicados na raiz. Envie um pull request pequeno com o ID do cartão, os resultados e uma captura se houver mudança visual.
5. O segundo colaborador revisa o contrato, as condições de erro e o aceite do cartão. Marque como concluído após integrar à main.

Use apenas recursos visuais próprios ou autorizados para publicação. Não inclua credenciais, arquivos .env ou PDFs comerciais no Git.

## Automatizar cartões

Confira os títulos com `node scripts/cartoes.mjs`. Após publicar o repositório, o mantenedor pode executar `node scripts/cartoes.mjs --publicar` para criar as issues em dellfinn/zombicide. O script ignora IDs encontrados nos títulos das mil issues mais recentes, inclusive encerradas. Preserve o prefixo entre colchetes.

## Preencher o acervo de Black Plague

Use o [controle compartilhado](docs/cartas.csv) ou baixe o [modelo Excel](docs/cartas.xlsx). O CSV é a versão de trabalho. O Excel é uma cópia inicial com filtros e não sincroniza alterações.

1. Escolha um ID livre, informe seu usuário em Responsável e passe de A fazer para Em andamento. Preserve a ordem e os IDs. E01–E71 são códigos internos de exemplares. Z01–Z54 seguem o número impresso.
2. Consulte as [fontes](docs/fontes.md). Preencha Fonte ou arquivo com um link ou caminho. Marque Sim em Imagem no Git apenas para arquivos autorizados já versionados. Para cópias idênticas, indique a mesma fonte após comparar as frentes.
3. Registre dúvidas em Observações. Na Z47, confira o título e o efeito na carta física. Marque Em revisão e envie um pull request só com as linhas alteradas do CSV.
4. Outra pessoa confere edição, número, frente e legibilidade, preenche Revisor e marca Concluída. Esse status encerra a conferência do acervo. A implementação das regras é acompanhada separadamente.
