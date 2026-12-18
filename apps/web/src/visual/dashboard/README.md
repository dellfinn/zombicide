# Ficha visual · C03

Importe `CharacterDashboard` de `./visual/dashboard`. Exemplo mínimo em JSX

```tsx
<CharacterDashboard name={definition.name} actions={state.actionsRemaining}
  health={state.health} maxHealth={state.maxHealth} xp={state.xp}
  conditions={state.conditions} dangerLevel={state.dangerLevel}
  abilities={definition.skills.filter(s=>state.unlockedSkillIds.includes(s.id))}/>
```

O botão com retrato expande e recolhe a ficha. Passe `portrait` como URL de imagem fornecida ou use o retrato vetorial de reserva. `player` é o rótulo do controlador, `active` identifica o turno. `equipment` e `backpack` recebem nomes em ordem. Use listas vazias para ausência confirmada. Dados ausentes ficam indicados. A interface exibe valores recebidos e não altera o domínio.

Para troca controlada use `roster`, `selectedId`, `onSelect(id)`. O pai atualiza todas as propriedades após selecionar. Ações de inventário pertencem ao módulo de inventário.

Verifique em Playwright com `npm run dev` ativo e `npx playwright test` na raiz. Confira troca de ficha, estado zero, acesso por teclado, retrato inválido e painel estreito. Contratos e subcomponentes públicos em CharacterDashboard.tsx.
