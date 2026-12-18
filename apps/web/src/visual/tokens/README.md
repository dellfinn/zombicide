# C02 · Marcadores 3D

Insira `<TokenLayer tokens={markers} onIntent={handleIntent}/>` dentro do Canvas. Para uma única peça, use `<BoardToken token={marker}/>`. Contratos em types.ts.

A missão fornece ID único, tipo, posição mundial XYZ, estado da porta, rotação horária em graus, escala, imagem local e quantidade quando disponíveis. A geometria segue a orientação do mapa e o ícone fica legível de frente. As portas recebem open ou closed. Demais peças aceitam active, inactive ou complete.

O padrão é visível e sem interação. Com interactive e onIntent, o clique emite apenas {id,kind}. A confirmação do servidor deve atualizar o estado. Não há posicionamento automático, áudio ou lógica de domínio. Para acesso por teclado, o HUD deve oferecer controles equivalentes.

Teste na raiz com `npx tsx --test apps/web/src/visual/tokens/tokens.test.mjs`.
