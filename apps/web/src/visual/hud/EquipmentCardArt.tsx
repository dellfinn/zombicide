import { resolveEquipmentCardArt } from "./equipmentCardCatalog";
import type { EquippedItemView } from "./types";

interface EquipmentCardArtProps {
  readonly item: EquippedItemView;
}

const IMG_STYLE = {
  width: "100%",
  height: "100%",
  objectFit: "contain" as const,
  display: "block",
  filter: "drop-shadow(0 4px 6px rgba(0, 0, 0, 0.78))",
  pointerEvents: "none" as const,
  userSelect: "none" as const,
};

/**
 * Renderiza a arte limpa oficial do catálogo de equipamentos de Zombicide: Black Plague
 * (e expansões) servida em /cards/equipment/.
 */
export function EquipmentCardArt({ item }: EquipmentCardArtProps) {
  const match = resolveEquipmentCardArt({
    definitionId: item.definitionId,
    name: item.name,
    category: item.category,
  });

  return (
    <img
      src={match.src}
      alt=""
      aria-hidden="true"
      data-equipment-slug={match.entry.slug}
      style={IMG_STYLE}
      draggable={false}
    />
  );
}
