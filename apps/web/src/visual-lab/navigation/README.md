# Navegação visual · C02

Use NavigationOverlay dentro do Canvas com graph, zoneId, enabled e onMove(to). O pai fornece a posição confirmada, desabilita ações pendentes ou fora de turno e apresenta recusas do servidor. A camada não desloca miniaturas. O renderizador da entidade anima apenas as posições recebidas.

O motor fornece vizinhos, custo básico, rota e visibilidade. A borda azul identifica a zona atual. Setas verdes indicam destinos diretos. O traçado de múltiplos passos serve para inspeção. Arrastar a partir de cinco pixels não envia comando.

zonePoint cobre a grade de teste z0–z8 em quadrados de lado 4. Para missões com zonas irregulares será necessário receber polígonos de interação. As áreas de imagem ausente não definem polígonos.

Teste com `npx tsx --test apps/web/src/visual/navigation/navigation.test.mjs`.
