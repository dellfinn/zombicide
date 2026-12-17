# Mesa web

- `src/main.tsx` mantém mapa, seleção e fichas locais. Equipamento fixo e habilidades são ilustrativos.
- `src/Board.tsx` gera o cenário 3D e informa a zona clicada (0–8 em ordem de leitura). Níveis 1–3 são variações visuais. Arraste para girar e use a roda para aproximar.
- `src/Portrait.tsx` contém os retratos vetoriais. `src/style.css` organiza cabeçalho, tabuleiro e ficha.
- `src/useRoom.ts` trata o Socket.IO. Abra duas abas com o mesmo `?sala=teste` para verificar distribuição de cartas, compra e troca de turno. O servidor valida ações.
- Execute `npm run build -w @vigilia/web` na raiz para checar tipos e gerar a versão de produção.

## Montagem do mapa

O manual de referência (p. 3 e missões a partir da p. 38) identifica peças reversíveis por número e lado. Cada missão escolhe seu conjunto e ilustra a disposição. Em Vigília, src/maps.ts fornece nove posições em ordem de leitura. Cada entrada identifica uma peça, a face A ou B e a rotação em quartos de volta no eixo Y. Board.tsx aplica a rotação em torno do centro antes de agrupar as instâncias. As miniaturas usam coordenadas do mundo. Só as peças de canto têm dois terrenos nesta versão.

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

Para o C01, siga o [guia de comparação visual](../../references/map/README.md). A cena procedural atual é provisória e ainda usa uma zona por peça.
