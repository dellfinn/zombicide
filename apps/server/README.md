# Salas

`npm run dev -w apps/server` • `npm test -w apps/server`. Configuração em index.ts e server.ts. PORT padrão 3001. WEB_ORIGIN padrão http://localhost:5173. GET /health.

Socket.IO • uma sala por conexão. Envie `join` com `{"room":"cinzas"}` (3–32 letras ASCII, números ou hífen). Participe com `action` e `{"type":"draw","revision":1}` ou `end` com a revisão atual. O servidor usa socket.id como identidade.

Receba `state` (snapshot de packages/engine, mãos públicas, ordem do baralho oculta) ou `denied` (mensagem). Na desconexão a mão retorna ao baralho e a última saída destrói a sala. Ambiente de desenvolvimento, sem autenticação, persistência ou retomada.
