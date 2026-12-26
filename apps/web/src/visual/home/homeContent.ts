import type { GraphicsQuality } from "../../gameSettings.ts";

export interface HomeChronicleEntry {
  readonly id: string;
  readonly chapter: string;
  readonly quote: string;
  readonly attribution: string;
}

export const HOME_CHRONICLES: readonly [HomeChronicleEntry, ...HomeChronicleEntry[]] = [
  {
    id: "watch-bells",
    chapter: "Crônica I · O Silêncio das Torres",
    quote:
      "Quando os sinos da vigília calam, só a chama dos faróis mantém a horda fora dos muros.",
    attribution: "Registro da Guarnição da Cidadela",
  },
  {
    id: "black-plague",
    chapter: "Crônica II · A Peste Negra",
    quote:
      "Nenhum ferro basta sem disciplina: cada porta arrombada desperta os corredores das vielas.",
    attribution: "Tomo Tático dos Sobreviventes",
  },
  {
    id: "necromancer",
    chapter: "Crônica III · O Chamado Arcano",
    quote:
      "Onde o Necromante ergue seu selo carmesim, os mortos marcham duas vezes antes do amanhecer.",
    attribution: "Notas de Baldric, o Arcanista",
  },
  {
    id: "dragon-fire",
    chapter: "Crônica IV · Fogo de Dragão",
    quote:
      "Diante de uma Abominação, guarde a bile e a tocha — apenas as chamas reduzem o colosso a cinzas.",
    attribution: "Forja de Samson",
  },
];

export interface HomeHeroShowcaseEntry {
  readonly id: "clovis" | "nelly" | "baldric" | "silas" | "samson" | "ann";
  readonly name: string;
  readonly title: string;
  readonly weapon: string;
  readonly skillLabel: string;
}

export const HOME_HERO_SHOWCASE: readonly HomeHeroShowcaseEntry[] = [
  {
    id: "clovis",
    name: "Clovis",
    title: "Cavaleiro da Guarda",
    weapon: "Espada Curta",
    skillLabel: "+1 Dado em Combate Corpo a Corpo",
  },
  {
    id: "baldric",
    name: "Baldric",
    title: "Mago das Cinzas",
    weapon: "Raio de Fogo",
    skillLabel: "Ação Gratuita de Magia por Turno",
  },
  {
    id: "silas",
    name: "Silas",
    title: "Arqueiro Élfico",
    weapon: "Arco Longo",
    skillLabel: "+1 nos Dados de Ataque à Distância",
  },
  {
    id: "nelly",
    name: "Nelly",
    title: "Batedora das Vielas",
    weapon: "Adaga",
    skillLabel: "Movimento Gratuito a Cada Turno",
  },
  {
    id: "samson",
    name: "Samson",
    title: "Ferreiro Inabalável",
    weapon: "Machado de Batalha",
    skillLabel: "Pele de Ferro · Defesa 5+ Nativa",
  },
  {
    id: "ann",
    name: "Ann",
    title: "Freira Guerreira",
    weapon: "Lâmina Sagrada",
    skillLabel: "Sede de Sangue · Investida Implacável",
  },
];

export interface HomeAtmosphereBudget {
  readonly emberCount: number;
  readonly ashCount: number;
  readonly mistCount: number;
  readonly enableParallax: boolean;
  readonly enableMotion: boolean;
}

export function resolveHomeAtmosphereBudget(
  quality: GraphicsQuality,
  reducedMotion: boolean,
): HomeAtmosphereBudget {
  if (reducedMotion) {
    return {
      emberCount: 14,
      ashCount: 8,
      mistCount: 3,
      enableParallax: false,
      enableMotion: false,
    };
  }
  if (quality === "low") {
    return {
      emberCount: 28,
      ashCount: 14,
      mistCount: 4,
      enableParallax: true,
      enableMotion: true,
    };
  }
  if (quality === "medium") {
    return {
      emberCount: 52,
      ashCount: 24,
      mistCount: 6,
      enableParallax: true,
      enableMotion: true,
    };
  }
  return {
    emberCount: 84,
    ashCount: 36,
    mistCount: 8,
    enableParallax: true,
    enableMotion: true,
  };
}

export interface ParallaxVector {
  readonly x: number;
  readonly y: number;
}

export function computeParallaxOffset(
  clientX: number,
  clientY: number,
  viewportWidth: number,
  viewportHeight: number,
  enabled: boolean,
): ParallaxVector {
  if (!enabled || viewportWidth <= 0 || viewportHeight <= 0) {
    return { x: 0, y: 0 };
  }
  const nx = Math.max(-1, Math.min(1, (clientX / viewportWidth - 0.5) * 2));
  const ny = Math.max(-1, Math.min(1, (clientY / viewportHeight - 0.5) * 2));
  return {
    x: Number(nx.toFixed(4)),
    y: Number(ny.toFixed(4)),
  };
}
