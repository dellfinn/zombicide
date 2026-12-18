# C08 · Dados visuais

Use `<DiceTray results={[2,5,6,1]} rollId={revision} highlighted={[1,2]} />` com resultados confirmados pelo servidor. As faces recebem a rotação inversa do valor indicado. CSS 3D evita outro contexto WebGL. Cada novo rollId repete a animação mesmo com números idênticos. O botão de avanço, a troca de rolagem e a desmontagem interrompem a anterior. O sistema respeita movimento reduzido ou `reducedMotion`.

O chamador informa os índices de destaque a partir de zero e o histórico opcional em `history`. O componente não sorteia, altera o domínio ou simula colisões. Uma lista vazia oculta o painel. Valores inválidos exibem alerta.

Teste na raiz com `npx tsx --test apps/web/src/visual/dice/dice.test.mjs`. Confira rolagens repetidas, redimensionamento e movimento reduzido ao integrar.
