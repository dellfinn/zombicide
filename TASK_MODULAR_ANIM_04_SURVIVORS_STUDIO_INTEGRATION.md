# TASK 04 — Integração de Posturas e Equipamentos Modulares nos Sobreviventes e Debug Studio 3D

## Contexto e Regras Obrigatórias
- Leia `AGENTS.md`, `docs/MASTER_PROMPT.md` e `apps/web/src/visual/survivors/README.md` antes de começar.
- Use o MCP `@Git` para todas as operações Git locais e o MCP `@Playwright` para validação visual em `http://localhost:5173/debug/studio` (sempre abrindo sua própria aba via `browser_tabs`).
- Crie e trabalhe em um **git worktree dedicado** com branch própria: `feat/modular-anim-04-survivors-studio` (nunca dê `git checkout` simultaneamente na árvore principal).
- Preserve alterações locais não relacionadas; nunca altere `packages/engine/`, `apps/server/`, `previews/`, `visual/animations/` ou `visual/equipment/`.
- Prefixe comandos de shell com `export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"`.
- Ao concluir, faça commits pequenos em Conventional Commits via `@Git`, sem merge automático na `main` e sem force push.

## Dependência de Integração
Esta frente conecta no runtime 3D (`GltfSurvivorModel.tsx`, `StudioViewport3D.tsx`, `DebugStudio.tsx`) os contratos criados pelos **Agentes 2 e 3**.
- **Recomendação de execução**: pode ser executada após o merge das branches dos Agentes 2 e 3, **ou** em paralelo utilizando feature-detection / contrato estrutural compatível com o Contrato Compartilhado abaixo (garantindo que `npm run build -w @vigilia/web` passe tanto isoladamente quanto após o merge).

## Contrato Compartilhado (Shared Contract — Idêntico nos 4 Agentes)

### 1. Posturas de Equipamento (`EquipmentStance`)
```ts
export type EquipmentStance =
  | 'unarmed'       // Sem arma equipada
  | 'sword_1h'      // espada, espada-curta, adaga, machado (1 mão)
  | 'heavy_2h'      // martelo, machado-duplo (arma pesada)
  | 'sword_shield'  // qualquer arma 1M + escudo, ou apenas escudo na mão esquerda
  | 'bow'           // arco-curto, arco-longo
  | 'crossbow'      // besta, besta-de-mao, besta-de-repeticao, besta-orc
  | 'magic'         // grimorio, grimorio-azul, pergaminho, tocha, bilis-de-dragao ou conjuração
```

### 2. Contratos Consumidos dos Agentes 2 e 3
- De `../animations`:
  - `resolveEquipmentStance(equippedItemIds)` -> `EquipmentStance`
  - `CharacterAnimationController.setStance(stance)` (se ainda não mesclado no worktree, usar guard seguro `'setStance' in controller` para manter o build verde antes do merge).
- De `../equipment`:
  - `resolveEquipmentLoadout(characterId, equippedItemIds, stance)` (ou fallback para `resolveEquipmentAttachment` caso o worktree ainda não tenha recebido o merge do Agente 3).

## Ownership Exclusivo de Arquivos

### Permitido criar / editar
- `apps/web/src/visual/survivors/GltfSurvivorModel.tsx`
- `apps/web/src/visual/survivors/tests/survivors.test.ts`
- `apps/web/src/visual/studio/StudioViewport3D.tsx`
- `apps/web/src/visual/studio/DebugStudio.tsx`
- `apps/web/src/visual/studio/tests/modularEquipmentStance.test.ts` (novo)

### PROIBIDO tocar
- `apps/web/src/visual/animations/*` (Agente 2)
- `apps/web/src/visual/equipment/*` (Agente 3)
- `apps/web/src/visual/enemies/*`
- `previews/*`, `tools/*`, `packages/engine/*`, `apps/server/*`.

## Requisitos Detalhados
1. **Tabuleiro 3D (`apps/web/src/visual/survivors/GltfSurvivorModel.tsx`)**:
   - Derivar a postura ativa (`EquipmentStance`) a partir de `equippedHandItemIds` sempre que o inventário equipado mudar — **sem recarregar o GLB do corpo do personagem**.
   - Atualizar o `CharacterAnimationController` com a nova postura (`setStance`) fazendo cross-fade suave da animação de `repouso` / `atacar` correspondente.
   - Acoplar os equipamentos usando `resolveEquipmentLoadout` (garantindo que combinações como `['escudo', 'espada']` ou `['adaga', 'adaga']` nunca colidam na mesma mão).
2. **Debug Studio 3D (`StudioViewport3D.tsx` e `DebugStudio.tsx`)**:
   - Exibir no painel lateral do Debug Studio a **postura ativa derivada** (ex.: `Postura: Arco (bow)`, `Postura: Espada + Escudo (sword_shield)`, `Postura: Magia (magic)`, `Postura: Desarmado (unarmed)`).
   - Adicionar presets rápidos de teste de equipamento no Debug Studio para qualquer herói selecionado:
     - `Desarmado`
     - `Espada` (`espada`)
     - `Espada + Escudo` (`espada` + `escudo`)
     - `Arco` (`arco-curto`)
     - `Adaga` (`adaga`)
     - `Martelo` (`martelo`)
     - `Magia` (`grimorio`)
   - Ao trocar equipamento no Debug Studio (seja via dropdown de Slot 1/Slot 2 ou pelos presets rápidos), trocar imediatamente o objeto 3D na mão **e** a postura/clipe ativo do personagem sem recarregar a malha corporal.
3. **Testes de Regressão e Validação Visual**:
   - Criar `apps/web/src/visual/studio/tests/modularEquipmentStance.test.ts` testando os presets de loadout e a derivação de postura para qualquer herói.
   - Atualizar `apps/web/src/visual/survivors/tests/survivors.test.ts` cobrindo troca dinâmica de equipamentos sem remontagem.
   - Com `npm run dev` ativo, abrir aba própria via `@Playwright` (`browser_tabs`) em `http://localhost:5173/debug/studio`, testar pelo menos 2 heróis trocando entre `Desarmado`, `Arco`, `Espada + Escudo` e `Magia`, confirmar 0 erros de console e capturar screenshots de evidência.

## Verificação Obrigatória
```bash
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node --test apps/web/src/visual/survivors/tests/survivors.test.ts apps/web/src/visual/studio/tests/modularEquipmentStance.test.ts
npm run build -w @vigilia/web
```
