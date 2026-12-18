# Mesa web

- `src/main.tsx` mantém mapa, seleção e fichas locais. Equipamento fixo e habilidades são ilustrativos.
- `src/Mission.tsx` é a mesa atual em Canvas 2D. Board.tsx e maps.ts são o protótipo 3D anterior.
- `src/Portrait.tsx` contém os retratos vetoriais. `src/style.css` organiza cabeçalho, tabuleiro e ficha.
- `src/useRoom.ts` trata o Socket.IO. Abra duas abas com o mesmo `?sala=teste` para verificar distribuição de cartas, compra e troca de turno. O servidor valida ações.
- Execute `npm run build -w @vigilia/web` na raiz para checar tipos e gerar a versão de produção.

## Montagem do mapa

As posições nas missões 0 a 4 seguem as matrizes das páginas 39–43 do manual. Cada face ocupa 1200 px de lado na exportação. A nitidez usa convolução leve no navegador. A ampliação não recupera detalhes perdidos. As lacunas ficam transparentes no PNG. No conjunto versionado, as duas peças da missão 0 estão ausentes e cinco da missão 4 estão disponíveis. O jogo abre na missão 4. Os marcadores e zonas jogáveis ainda estão pendentes.

Importar faces aceita arquivos quadrados JPG, PNG ou WebP como 8R.png. Para uma face ausente, forneça a orientação do diagrama. Para substituir um recorte mantenha a orientação da referência. Os arquivos ficam apenas na aba.

Collection.tsx exibe seis dados locais em SVG e um catálogo físico separado do baralho experimental do servidor. O acervo reconhece E01–E71 e Z01–Z54 pelo nome do arquivo. Os códigos E seguem a ordem local do inventário da página 4. Confira as [fontes](../../docs/fontes.md).

Para C06, separar a peça física das zonas internas. Transformar portas, paredes e conectores junto com a peça. Ligar apenas conectores opostos coincidentes. Testar quatro rotações, troca de face e paredes entre módulos. O protótipo atual usa uma zona por peça.

### Montador independente · C01

Abra /mapas.html no servidor local. Importe de uma a nove imagens quadradas próprias, configure as colunas e gire ou troque peças adjacentes. Avançar na última posição troca com a primeira. A exportação PNG mantém até 1536 pixels por peça. Os arquivos ficam na aba. A mesa Three.js ainda não importa o PNG.

O [manual consultado](https://tablegames.com.br/wp-content/uploads/2017/10/zombicide_black_plague_manual_table_games.pdf) identifica as faces das peças por número e sufixo. Lista para conferência de inventário, sem indicar posição ou orientação

| Missão | Peças |
|---|---|
| 0 | 4V, 9R |
| 1 | 1V, 2R, 8V, 9V |
| 2 | 4V, 5R, 7V, 8R |
| 3 | 1R, 2R, 3V, 4V, 5R, 9V |
| 4 | 1R, 2R, 3R, 5R, 6R, 8R |

Para o C01, siga o [guia de comparação visual](../../references/map/README.md). A cena procedural atual é provisória e ainda usa uma zona por peça.

O acervo também mostra as referências em references/characters para inspeção. As fichas e a imagem de evento ficam separadas dos 125 registros.

A busca de Collection.tsx usa cardNames.json com ID e par de nomes PT e EN. A fonte é docs/cartas.csv (ID, Carta ou categoria, Nome ou categoria em inglês). Mantenha os mesmos 125 IDs ao atualizar a lista. A pesquisa ignora capitalização e acentos. As entradas usam categorias traduzidas. O catálogo de expansões fica separado.

Para completar visualmente as missões 0–4 em desenvolvimento local, use o [acervo opcional](../../references/map/README.md#referências-completas-usadas-apenas-localmente), fora do build e da distribuição. O modo `?referencias=base` mostra somente as referências versionadas e quaisquer arquivos importados naquela aba.
