# Inventário visual · C07

Use `<InventoryPanel hand={hand} remaining={remaining} draw={podeComprar ? draw : undefined} />`. Os nomes da sala e os códigos do catálogo são aceitos. Passe imagens locais por código em images, e textos confirmados em descriptions. Inspecione e vire uma carta com clique.

Ações opcionais equip, unequip, trade, discard e reorder emitem intenções, sem atualizar o inventário localmente. Reordenar aceita arraste ou botões na inspeção. O adaptador define o parceiro da troca e deve validar a revisão. Forneça instanceIds estáveis e únicos na ordem da mão antes de habilitar alterações individuais. O índice local serve só para apresentação. Sem callbacks, apenas a consulta fica disponível.

A sala atual permite compra. Descarte, equipamento e troca dependem do servidor. Teste com `npx tsx --test apps/web/src/visual/inventory/hand.test.mjs` a partir da raiz.
