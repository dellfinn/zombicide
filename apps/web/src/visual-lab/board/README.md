# C01 · Renderizador de peças

Dentro do Canvas R3F, use `<BoardRenderer tiles={[{id:'a',x:0,z:0,rotation:90,texture:url}]} size={4} />`. Insira miniaturas e zonas como filhos em coordenadas globais, com altura acima de 0,003. O Canvas controla câmera e sombras. Use `lighting={false}` se já houver luzes externas.

Cada ID é único. X cresce à direita e Z para baixo na vista superior. O centro da peça é a origem local e a rotação é horária em graus múltiplos de 90. Use tileToWorld e worldToTile para pontos locais e globais. Os recortes são ancorados no canto superior esquerdo como no Canvas 2D. A área faltante fica escura. Sem URL, o piso é neutro para testes. Vermelho indica erro de carregamento.

Texturas são compartilhadas por URL e liberadas no último desmonte. O chamador mantém URLs blob válidas durante a exibição. O componente não emite comandos, nem calcula zonas.

Teste na raiz com `npx tsx --test apps/web/src/visual/board/board.test.mjs`.
