# Menu Principal Cinematográfico (`apps/web/src/visual/home/`)

Tela inicial de *Vigília de Cinzas* (*Zombicide: Black Plague 3D*) com palco cinematográfico, partículas 2D em tempo real e motor dedicado de áudio do menu.

## Arquitetura

- `HomeScreen.tsx` + `HomeScreen.module.css` — Palco em tela cheia com enquadramento da arte heroica (`home-hero-art.jpg`), movimento *Ken Burns* + parallax por cursor, vinheta cinematográfica, monólito de comando ornamentado (`shield-badge-gold.webp`, `corner-filigree-gold.svg`, `texture-obsidian.svg`), hierarquia clara de CTA (`Continuar Partida` / `Campanha Solo`) e navegação por teclado (`↑`/`↓`, `M` para alternar som, `N` para trocar de trilha).
- `HomeAtmosphereCanvas.tsx` — Canvas 2D leve (60 FPS, sem `backdrop-filter: blur`) com clarão pulsante de tochas, brumas baixas, cinzas em suspensão e brasas incandescentes escaladas por `settings.graphicsQuality` e pausadas automaticamente quando `document.hidden` ou `reducedMotion` está ativo.
- `HomeChroniclesPanel.tsx` — Placa ornamentada de **Crônicas da Vigília** (rotação automática com seletores manuais) combinada com a faixa **Companhia da Vigília** (6 medalhões oficiais dos sobreviventes exibindo dossiê de arma inicial e habilidade azul ao passar o mouse ou selecionar).
- `HomeAudioBar.tsx` — Rodapé cinematográfico com deck interativo de áudio (equalizador animado em tempo real, indicador de desbloqueio de autoplay, botão mudo/som e troca de faixa da trilha sonora).
- `homeContent.ts` — Catálogo puro de crônicas, sobreviventes, cálculo de parallax (`computeParallaxOffset`) e orçamento de partículas (`resolveHomeAtmosphereBudget`).

## Áudio do Menu (`apps/web/src/audio/homeAudio.ts` + `useHomeAudio.ts`)

- **Trilha sonora orquestral**: playlist rotativa com crossfade suave utilizando faixas licenciadas já versionadas em `public/audio/` (`dark-bishop.mp3`, `necromancy.mp3`, `exploration.mp3`, `tension-alt.ogg`, `exploration-alt.ogg`).
- **Ambiência procedural (Web Audio API)**: braseiro crepitante, vento noturno nas muralhas e sino medieval de bronze na ativação inicial.
- **SFX táteis de interface**: `hover` metálico suave (com *throttle* e leve variação de pitch), `primary`, `select`, `parchment`, `discard` e `track`.
- **Integração com Configurações**: reage em tempo real a `masterVolume`, `musicVolume`, `sfxVolume`, `graphicsQuality`, `enableFilmGrain` e `reducedMotion`, e permanece silencioso em ambientes automatizados (`isAutomatedBrowserEnvironment()`).
