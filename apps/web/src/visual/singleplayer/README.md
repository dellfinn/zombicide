# Modo Single Player (`apps/web/src/visual/singleplayer`)

Interface dedicada para configurar, iniciar, salvar e retomar partidas solo offline na Mesa 3D usando `@vigilia/engine/singleplayer`.

## Arquivos

- `SinglePlayerSetup.tsx`: tela de preparação solo (1 a 6 sobreviventes com retratos oficiais, formações rápidas, seleção de cenário 0–4, dificuldade da horda e retomada de partida salva).
- `SoloOutcomeModal.tsx`: modal de vitória/derrota com estatísticas da partida e ações de reinício ou retorno ao setup.
- `soloStorage.ts`: persistência local segura via `localStorage` (`vigilia:solo-match:v2`, com limpeza automática da chave legada `v1` e validação estrutural da grade 3×3) e helpers puros testáveis em Node.
