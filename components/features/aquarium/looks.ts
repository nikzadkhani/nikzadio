/**
 * How each version of the tank is drawn. "2021" matches PA3.java: a black
 * background, one white light from (1, 1, 1), a purple wire tank, a black and
 * white checked floor, orange fish, a blue shark and green food. The other
 * three are face-lift options over the same fish and the same matrix stack.
 */
export type RGB = [number, number, number];
export type LookId = "2021" | "lagoon" | "abyss" | "clay";

export interface Look {
  id: LookId;
  label: string;
  blurb: string;
  /** background gradient, top and bottom; equal colours for a flat fill */
  skyTop: RGB;
  skyBottom: RGB;
  /** sun shafts through the water, 0 for none */
  rays: number;
  vignette: number;
  fog: RGB;
  fogNear: number;
  fogFar: number;
  /** hemisphere ambient: colour from above and from below */
  ambientTop: RGB;
  ambientBottom: RGB;
  light: RGB;
  specular: number;
  shininess: number;
  rim: RGB;
  rimPower: number;
  caustics: number;
  /** wrap lighting, a cheap soft-skin look: 0 is plain Lambert */
  wrap: number;
  fish: RGB[];
  /** colour the underside fades to, as a share of white */
  belly: number;
  shark: RGB;
  food: RGB;
  foodGlow: number;
  floor: "checker" | "dunes";
  sand: RGB;
  wireTank: RGB | null;
  kelp: RGB | null;
  shadows: number;
  motes: RGB | null;
  bubbles: RGB | null;
  eyes: RGB | null;
  /** fish shine a little when they eat or are watched */
  glow: number;
  /** text and chip colour that reads on this background */
  ink: "light" | "dark";
}

const ORANGE: RGB = [1, 0.6, 0.2];

export const LOOKS: Record<LookId, Look> = {
  "2021": {
    id: "2021",
    label: "2021",
    blurb: "The original, as PA3.java drew it.",
    skyTop: [0, 0, 0],
    skyBottom: [0, 0, 0],
    rays: 0,
    vignette: 0,
    fog: [0, 0, 0],
    fogNear: 100,
    fogFar: 200,
    ambientTop: [0.25, 0.25, 0.25],
    ambientBottom: [0.25, 0.25, 0.25],
    light: [1, 1, 1],
    specular: 0,
    shininess: 1,
    rim: [0, 0, 0],
    rimPower: 1,
    caustics: 0,
    wrap: 0,
    fish: [ORANGE],
    belly: 0,
    shark: [0.3, 0.6, 1],
    food: [0, 1, 0.1],
    foodGlow: 0,
    floor: "checker",
    sand: [1, 1, 1],
    wireTank: [0.65, 0, 0.45],
    kelp: null,
    shadows: 0,
    motes: null,
    bubbles: null,
    eyes: null,
    glow: 0,
    ink: "light",
  },
  lagoon: {
    id: "lagoon",
    label: "Lagoon",
    blurb: "Sunlit shallow water, caustics on the sand, sea grass.",
    skyTop: [0.36, 0.78, 0.82],
    skyBottom: [0.03, 0.27, 0.36],
    rays: 0.32,
    vignette: 0.35,
    fog: [0.06, 0.36, 0.44],
    fogNear: 5.5,
    fogFar: 14,
    ambientTop: [0.55, 0.78, 0.8],
    ambientBottom: [0.18, 0.3, 0.3],
    light: [1, 0.96, 0.85],
    specular: 0.45,
    shininess: 40,
    rim: [0.7, 0.95, 1],
    rimPower: 2.5,
    caustics: 0.55,
    wrap: 0.35,
    fish: [
      [1, 0.52, 0.16],
      [1, 0.78, 0.3],
      [0.98, 0.4, 0.3],
      [1, 0.93, 0.82],
      [1, 0.62, 0.22],
      [0.97, 0.7, 0.55],
    ],
    belly: 0.35,
    shark: [0.36, 0.5, 0.6],
    food: [0.86, 0.6, 0.3],
    foodGlow: 0,
    floor: "dunes",
    sand: [0.93, 0.84, 0.66],
    wireTank: null,
    kelp: [0.3, 0.62, 0.36],
    shadows: 0.32,
    motes: [0.9, 1, 1],
    bubbles: [0.85, 0.97, 1],
    eyes: [0.06, 0.07, 0.09],
    glow: 0.5,
    ink: "light",
  },
  abyss: {
    id: "abyss",
    label: "Abyss",
    blurb: "Deep night water and glowing fish. Made for dark mode.",
    skyTop: [0.03, 0.09, 0.17],
    skyBottom: [0.0, 0.01, 0.03],
    rays: 0.06,
    vignette: 0.6,
    fog: [0.01, 0.04, 0.08],
    fogNear: 5,
    fogFar: 13,
    ambientTop: [0.08, 0.14, 0.24],
    ambientBottom: [0.02, 0.03, 0.06],
    light: [0.45, 0.62, 0.95],
    specular: 0.6,
    shininess: 60,
    rim: [0.3, 0.95, 1],
    rimPower: 2,
    caustics: 0.12,
    wrap: 0.2,
    fish: [
      [0.4, 0.95, 1],
      [1, 0.45, 0.85],
      [0.55, 1, 0.7],
      [1, 0.75, 0.35],
      [0.55, 0.6, 1],
      [0.4, 0.95, 1],
    ],
    belly: 0.15,
    shark: [0.16, 0.22, 0.32],
    food: [1, 0.85, 0.45],
    foodGlow: 0.9,
    floor: "dunes",
    sand: [0.12, 0.15, 0.22],
    wireTank: null,
    kelp: [0.1, 0.32, 0.36],
    shadows: 0,
    motes: [0.5, 0.95, 1],
    bubbles: [0.45, 0.75, 1],
    eyes: [0.92, 0.98, 1],
    glow: 1,
    ink: "light",
  },
  clay: {
    id: "clay",
    label: "Clay",
    blurb: "Clean clay shapes on paper, to see the geometry itself.",
    skyTop: [0.98, 0.98, 0.97],
    skyBottom: [0.91, 0.9, 0.88],
    rays: 0,
    vignette: 0.12,
    fog: [0.93, 0.92, 0.9],
    fogNear: 8,
    fogFar: 20,
    ambientTop: [0.78, 0.78, 0.8],
    ambientBottom: [0.5, 0.47, 0.44],
    light: [0.62, 0.6, 0.57],
    specular: 0.12,
    shininess: 16,
    rim: [1, 1, 1],
    rimPower: 3,
    caustics: 0,
    wrap: 0.5,
    fish: [
      [0.96, 0.55, 0.36],
      [0.98, 0.78, 0.45],
      [0.92, 0.47, 0.5],
      [0.98, 0.94, 0.88],
      [0.95, 0.65, 0.4],
      [0.85, 0.6, 0.55],
    ],
    belly: 0.25,
    shark: [0.52, 0.6, 0.68],
    food: [0.45, 0.42, 0.38],
    foodGlow: 0,
    floor: "dunes",
    sand: [0.9, 0.88, 0.84],
    wireTank: null,
    kelp: [0.55, 0.68, 0.55],
    shadows: 0.22,
    motes: null,
    bubbles: [0.75, 0.75, 0.75],
    eyes: [0.11, 0.1, 0.09],
    glow: 0.3,
    ink: "dark",
  },
};

export const NEW_LOOKS: LookId[] = ["lagoon", "abyss", "clay"];
