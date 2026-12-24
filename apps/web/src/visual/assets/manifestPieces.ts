import type { AssetManifestEntry } from "./manifestTypes.ts";

function piece(
  id: string,
  scale: number,
  yOffset: number,
  extra?: Partial<AssetManifestEntry>,
): AssetManifestEntry {
  return {
    id,
    path: `pecas/${id}.glb`,
    category: "piece",
    scale,
    rotationY: 0,
    yOffset,
    ...extra,
  };
}

export const PIECE_MANIFEST: Readonly<Record<string, AssetManifestEntry>> = {
  "porta-neutra-fechada": piece("porta-neutra-fechada", 0.46, 0, {
    animationPath: "animacoes/porta.glb",
    fallbackId: "door-procedural",
  }),
  "porta-neutra-aberta": piece("porta-neutra-aberta", 0.46, 0, {
    fallbackId: "door-procedural",
  }),
  "porta-azul-fechada": piece("porta-azul-fechada", 0.46, 0, {
    animationPath: "animacoes/porta.glb",
    fallbackId: "door-procedural",
  }),
  "porta-azul-aberta": piece("porta-azul-aberta", 0.46, 0, {
    fallbackId: "door-procedural",
  }),
  "porta-verde-fechada": piece("porta-verde-fechada", 0.46, 0, {
    animationPath: "animacoes/porta.glb",
    fallbackId: "door-procedural",
  }),
  "porta-verde-aberta": piece("porta-verde-aberta", 0.46, 0, {
    fallbackId: "door-procedural",
  }),
  "cripta-amarela-fechada": piece("cripta-amarela-fechada", 0.52, 0, {
    animationPath: "animacoes/cripta.glb",
    fallbackId: "crypt-procedural",
  }),
  "cripta-amarela-aberta": piece("cripta-amarela-aberta", 0.52, 0, {
    fallbackId: "crypt-procedural",
  }),
  "cripta-violeta-fechada": piece("cripta-violeta-fechada", 0.52, 0, {
    animationPath: "animacoes/cripta.glb",
    fallbackId: "crypt-procedural",
  }),
  "cripta-violeta-aberta": piece("cripta-violeta-aberta", 0.52, 0, {
    fallbackId: "crypt-procedural",
  }),
  "camara-cripta": piece("camara-cripta", 1, 0, {
    fallbackId: "vault-chamber-procedural",
  }),
  "surgimento-vermelho": piece("surgimento-vermelho", 0.56, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "surgimento-azul": piece("surgimento-azul", 0.56, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "surgimento-verde": piece("surgimento-verde", 0.56, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "portal-necromante-azul": piece("portal-necromante-azul", 0.58, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "portal-necromante-marrom": piece("portal-necromante-marrom", 0.58, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "portal-necromante-vinho": piece("portal-necromante-vinho", 0.58, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "portal-necromante-roxo": piece("portal-necromante-roxo", 0.58, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "portal-necromante-cinza": piece("portal-necromante-cinza", 0.58, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "portal-necromante-castanho-claro": piece("portal-necromante-castanho-claro", 0.58, 0.015, {
    fallbackId: "spawn-procedural",
  }),
  "objetivo-vermelho": piece("objetivo-vermelho", 0.6, 0.015, {
    fallbackId: "objective-procedural",
  }),
  "objetivo-azul": piece("objetivo-azul", 0.6, 0.015, {
    fallbackId: "objective-procedural",
  }),
  "objetivo-verde": piece("objetivo-verde", 0.6, 0.015, {
    fallbackId: "objective-procedural",
  }),
  "objetivo-livro-negro": piece("objetivo-livro-negro", 0.9, 0.14, {
    fallbackId: "black-book-procedural",
  }),
  "farol-vigilia": piece("farol-vigilia", 0.9, 0.02, {
    fallbackId: "beacon-procedural",
  }),
  "primeiro-jogador": piece("primeiro-jogador", 0.52, 0.015),
  saida: piece("saida", 0.62, 0.015, { fallbackId: "exit-procedural" }),
  barulho: piece("barulho", 0.54, 0.015, { fallbackId: "noise-procedural" }),
  "acao-gratis": piece("acao-gratis", 0.52, 0.015),
  apodrecido: piece("apodrecido", 0.54, 0.015),
  "bilis-derramada": piece("bilis-derramada", 0.62, 0.015),
  dado: piece("dado", 1, 0, { fallbackId: "dice-svg" }),
};
