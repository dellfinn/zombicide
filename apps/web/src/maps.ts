// A mesma peça de canto tem torre na face A e bosque na B.
type Face = "A" | "B";
type Rotation = 0 | 1 | 2 | 3;
type Placement = { id: number; face: Face; rotation: Rotation };
const corners = [0, 2, 6, 8];
function layout(faces: Face[], turn: Rotation): Placement[] {
  return Array.from({ length: 9 }, (_, slot) => {
    const corner = corners.indexOf(slot);
    return {
      id: corner < 0 ? slot : corners[(corner + turn) % 4],
      face: faces[corner] ?? "A",
      rotation: slot >= 6 && corner >= 0 ? 2 : corner >= 0 ? 0 : turn,
    };
  });
}
export const maps = [
  layout(["A", "B", "B", "A"], 0),
  layout(["B", "B", "B", "B"], 1),
  layout(["A", "A", "A", "A"], 2),
];
