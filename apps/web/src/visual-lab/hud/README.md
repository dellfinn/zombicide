# HUD · C05

Use `<GameHUD header={title} board={scene} players={roster} dashboard={sheet} actions={controls} history={log}/>`. Todos os espaços aceitam ReactNode. Omita os que estiverem vazios. O componente ocupa a janela inteira e reserva altura ao Canvas. Em telas estreitas, os participantes e a ficha ficam após a mesa. Coloque mensagens recentes no início do histórico.

`HUDAction` recebe label, onClick e, opcionalmente, hint, blocked (motivo), pressed, pending e icon. A intenção fica bloqueada durante processamento ou impedimento. O servidor valida a ação. Os estados vêm do chamador.

Para validar a integração, rode Playwright com o frontend ativo. Verifique altura do Canvas, rolagem da ficha e acesso por teclado aos motivos de bloqueio. Evite aninhar a HUD nos elementos main ou section legados devido às dimensões globais.
