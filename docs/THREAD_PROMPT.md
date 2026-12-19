# Prompt de abertura de thread (Zombicide)

Copie e cole o bloco abaixo ao abrir uma nova thread para qualquer agente trabalhar no repositório:

```text
@Git @desktop-commander @Playwright @codebase-memory-mcp

Leia o AGENTS.md, o docs/MASTER_PROMPT.md (contratos e ambiente) e o README.md do módulo afetado antes de alterar qualquer código. Use os MCPs disponíveis sempre que possível — especialmente o @Git para todas as operações Git locais, @codebase-memory-mcp para indexar, localizar símbolos, rastrear chamadas e mapear impacto de mudanças no código, @desktop-commander para shell/arquivos e @Playwright para validar visualmente em http://localhost:5173 com o npm run dev ativo.

O Chrome do @Playwright roda em modo headless em segundo plano (porta 9222, sem roubar foco). Sempre abra e use sua própria aba via browser_tabs para não sobrescrever a navegação de outros agentes.

Quando eu pedir trabalho paralelo (múltiplas frentes ou agentes simultâneos), crie e utilize um git worktree dedicado com branch própria (feat/...) para cada frente — nunca faça git checkout simultaneamente na mesma árvore de trabalho e respeite estritamente o escopo de arquivos de cada frente, sem tocar em arquivos compartilhados fora do escopo autorizado.

Respeite a arquitetura do projeto: regras puras em packages/engine (sem DOM, React, Three.js ou Socket.IO), servidor autoritativo em apps/server e cena/HUD em apps/web. Para qualquer mudança visual no tabuleiro, personagens ou HUD, inspecione primeiro as referências reais em references/ antes de implementar.

Toda correção de bug ou comportamento novo deve incluir testes de regressão (e de performance quando aplicável). Lembre-se de prefixar comandos de shell com export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH" e validar com npm run build, node --test e/ou deno test (já que o tsx do npm test pode falhar com EPERM no sandbox do macOS).

Ao concluir, deixe todas as alterações commitadas via @Git seguindo Conventional Commits, preservando alterações locais não relacionadas, sem merge automático na main e sem force push, prontas para eu revisar e fazer push.
```

## Subir o Chrome do `@Playwright` em segundo plano (sem roubar foco no macOS)

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new \
  --use-gl=angle \
  --use-angle=metal \
  --window-size=1440,900 \
  --remote-debugging-port=9222 \
  --user-data-dir=/tmp/chrome-playwright-mcp
```
