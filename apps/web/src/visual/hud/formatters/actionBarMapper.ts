import type {
  ActionAvailability,
  ActionBarExtraAvailability,
  CharacterSheetViewModel,
  HudActionButtonView,
  HudActionIntent,
  HudActionKind,
} from "../types.ts";

export function findActionAvailability(
  actions: readonly ActionAvailability[],
  action: ActionAvailability["action"],
): ActionAvailability | undefined {
  return actions.find((entry) => entry.action === action);
}

interface ActionButtonSpec {
  readonly kind: HudActionKind;
  readonly label: string;
  readonly shortLabel: string;
  readonly shortcut: string;
  readonly isPrimary: boolean;
  readonly isDestructive?: boolean;
}

function buildDisabledActionBar(
  interactLabel: string,
  interactShortLabel: string,
): readonly HudActionButtonView[] {
  const unavailableReason = "Nenhum sobrevivente selecionado.";
  const specs: readonly ActionButtonSpec[] = [
    { kind: "move", label: "Mover", shortLabel: "Mover", shortcut: "M", isPrimary: false },
    { kind: "search", label: "Buscar", shortLabel: "Buscar", shortcut: "B", isPrimary: false },
    {
      kind: "equip",
      label: "Equipar / Reorganizar",
      shortLabel: "Equipar",
      shortcut: "I",
      isPrimary: false,
    },
    { kind: "trade", label: "Trocar", shortLabel: "Trocar", shortcut: "T", isPrimary: false },
    { kind: "attack", label: "Atacar", shortLabel: "Atacar", shortcut: "A", isPrimary: true },
    {
      kind: "open_door",
      label: "Abrir Porta",
      shortLabel: "Porta",
      shortcut: "P",
      isPrimary: false,
    },
    {
      kind: "make_noise",
      label: "Fazer Barulho",
      shortLabel: "Barulho",
      shortcut: "N",
      isPrimary: false,
    },
    {
      kind: "interact",
      label: interactLabel,
      shortLabel: interactShortLabel,
      shortcut: "F",
      isPrimary: false,
    },
    {
      kind: "end_turn",
      label: "Encerrar Turno",
      shortLabel: "Encerrar",
      shortcut: "Enter",
      isPrimary: false,
      isDestructive: true,
    },
  ];

  return specs.map((spec) => {
    const button: HudActionButtonView = {
      kind: spec.kind,
      label: spec.label,
      shortLabel: spec.shortLabel,
      shortcut: spec.shortcut,
      enabled: false,
      disabledReason: unavailableReason,
      isPrimary: spec.isPrimary,
      isDestructive: spec.isDestructive,
    };
    return button;
  });
}

function resolveAvailabilityButton(
  spec: ActionButtonSpec,
  availability: ActionAvailability | undefined,
  fallbackReason: string,
): HudActionButtonView {
  const enabled = availability?.enabled ?? false;
  return {
    ...spec,
    enabled,
    disabledReason: enabled ? null : (availability?.disabledReason ?? fallbackReason),
  };
}

export function mapActionBarItems(
  sheet: CharacterSheetViewModel | null,
  extra?: ActionBarExtraAvailability,
): readonly HudActionButtonView[] {
  const interactLabel = extra?.interactLabel ?? "Acender Farol";
  const interactShortLabel = extra?.interactShortLabel ?? "Farol";

  if (!sheet) {
    return buildDisabledActionBar(interactLabel, interactShortLabel);
  }

  const defaultTurnBlock = !sheet.isActiveTurn
    ? "Aguarde o seu turno."
    : sheet.actionsRemaining <= 0
      ? "Sem ações restantes neste turno."
      : null;

  const fallbackReason = defaultTurnBlock ?? "Ação indisponível.";

  const hasInventoryItems =
    sheet.hands.length > 0 || sheet.backpack.length > 0 || sheet.armor !== null;
  const equipEnabled = extra?.canEquip ?? (defaultTurnBlock === null && hasInventoryItems);
  const equipDisabledReason = equipEnabled
    ? null
    : (extra?.equipDisabledReason ??
      defaultTurnBlock ??
      "Nenhum item no inventário para reorganizar.");

  const interactEnabled = extra?.canInteract ?? false;
  const interactDisabledReason = interactEnabled
    ? null
    : (extra?.interactDisabledReason ??
      defaultTurnBlock ??
      "Nenhum farol ou ponto de interação nesta zona.");

  return [
    resolveAvailabilityButton(
      { kind: "move", label: "Mover", shortLabel: "Mover", shortcut: "M", isPrimary: false },
      findActionAvailability(sheet.actions, "move"),
      fallbackReason,
    ),
    resolveAvailabilityButton(
      { kind: "search", label: "Buscar", shortLabel: "Buscar", shortcut: "B", isPrimary: false },
      findActionAvailability(sheet.actions, "search"),
      fallbackReason,
    ),
    {
      kind: "equip",
      label: "Equipar / Reorganizar",
      shortLabel: "Equipar",
      shortcut: "I",
      enabled: equipEnabled,
      disabledReason: equipDisabledReason,
      isPrimary: false,
    },
    resolveAvailabilityButton(
      { kind: "trade", label: "Trocar", shortLabel: "Trocar", shortcut: "T", isPrimary: false },
      findActionAvailability(sheet.actions, "trade"),
      fallbackReason,
    ),
    resolveAvailabilityButton(
      { kind: "attack", label: "Atacar", shortLabel: "Atacar", shortcut: "A", isPrimary: true },
      findActionAvailability(sheet.actions, "attack"),
      fallbackReason,
    ),
    resolveAvailabilityButton(
      {
        kind: "open_door",
        label: "Abrir Porta",
        shortLabel: "Porta",
        shortcut: "P",
        isPrimary: false,
      },
      findActionAvailability(sheet.actions, "open_door"),
      fallbackReason,
    ),
    {
      kind: "make_noise",
      label: "Fazer Barulho",
      shortLabel: "Barulho",
      shortcut: "N",
      enabled: defaultTurnBlock === null,
      disabledReason: defaultTurnBlock,
      isPrimary: false,
    },
    {
      kind: "interact",
      label: interactLabel,
      shortLabel: interactShortLabel,
      shortcut: "F",
      enabled: interactEnabled,
      disabledReason: interactDisabledReason,
      isPrimary: false,
    },
    resolveAvailabilityButton(
      {
        kind: "end_turn",
        label: "Encerrar Turno",
        shortLabel: "Encerrar",
        shortcut: "Enter",
        isPrimary: false,
        isDestructive: true,
      },
      findActionAvailability(sheet.actions, "end_turn"),
      sheet.isActiveTurn ? "Ação indisponível." : "Aguarde o seu turno.",
    ),
  ];
}

export function createHudActionIntent(kind: HudActionKind, characterId: string): HudActionIntent {
  return { type: kind, characterId };
}
