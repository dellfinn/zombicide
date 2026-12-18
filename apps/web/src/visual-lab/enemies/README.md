# Inimigos · C14

Dentro de um Canvas React Three Fiber, use `<EnemyGroup position={[0,0,0]} count={3}/>`. Origem no centro da formação, chão em Y=0. O componente desenha uma malha instanciada por grupo. O contador acompanha o destino e ignora cliques.

- `kind` aceita common, fast, heavy, special ou boss. Miniaturas genéricas originais feitas com primitivas em EnemyGroup.tsx, sem recursos externos.
- `facing` em radianos, `selected` realça a base. `onClick` opcional solicita seleção do grupo. Sem callback, a interação passa para a camada de navegação.
- Alterar posição anima o grupo. `action` aceita idle, attack ou remove. Para saída animada aguarde 330 ms antes de desmontar. O componente não cria entidades nem resolve ações.
- layout.ts dimensiona a formação em até 3 × 2 unidades. Testar na raiz com `node --test apps/web/src/visual/enemies/layout.test.mjs` no Node 24. Valida espaçamento e quantidade. Medição de GPU depende da cena integrada.
