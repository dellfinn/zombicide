// Posições em uma grade 3×3. Faces opostas somam sete.
export const faces = [
  {x:0, y:0, pips:[5]},
  {x:0, y:90, pips:[1,9]},
  {x:90, y:0, pips:[1,5,9]},
  {x:-90, y:0, pips:[1,3,7,9]},
  {x:0, y:-90, pips:[1,3,5,7,9]},
  {x:0, y:180, pips:[1,3,4,6,7,9]},
]
export const validRoll = (values:readonly number[]) =>
  values.every(n=>Number.isInteger(n) && n>=1 && n<=6)
