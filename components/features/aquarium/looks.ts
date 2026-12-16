/**
 * How each version of the tank is lit. "2021" matches PA3.java: a black
 * background, one white light from (1, 1, 1), a purple wire tank and a black
 * and white checked floor. The others light one theme each.
 */
export type RGB = [number, number, number];
export type LookId = "2021" | "reef" | "kelp" | "deep";

export interface Look {
  id: LookId;
  label: string;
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
  /** colour the underside fades to, as a share of white */
  belly: number;
  food: RGB;
  foodGlow: number;
  floor: "checker" | "dunes";
  sand: RGB;
  wireTank: RGB | null;
  shadows: number;
  motes: RGB | null;
  bubbles: RGB | null;
  /** fish shine a little when they eat or are watched */
  glow: number;
  /** text and chip colour that reads on this background */
  ink: "light" | "dark";
}

export const LOOKS: Record<LookId, Look> = {
  "2021": {
    id: "2021",
    label: "Original",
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
    belly: 0,
    food: [0, 1, 0.1],
    foodGlow: 0,
    floor: "checker",
    sand: [1, 1, 1],
    wireTank: [0.65, 0, 0.45],
    shadows: 0,
    motes: null,
    bubbles: null,
    glow: 0,
    ink: "light",
  },
  reef: {
    id: "reef",
    label: "Reef",
    skyTop: [0.4, 0.8, 0.86],
    skyBottom: [0.04, 0.3, 0.42],
    rays: 0.3,
    vignette: 0.35,
    fog: [0.08, 0.4, 0.5],
    fogNear: 5.5,
    fogFar: 15,
    ambientTop: [0.58, 0.8, 0.84],
    ambientBottom: [0.22, 0.32, 0.32],
    light: [1, 0.97, 0.88],
    specular: 0.45,
    shininess: 40,
    rim: [0.7, 0.95, 1],
    rimPower: 2.5,
    caustics: 0.55,
    wrap: 0.35,
    belly: 0.3,
    food: [0.86, 0.6, 0.3],
    foodGlow: 0,
    floor: "dunes",
    sand: [0.66, 0.61, 0.49],
    wireTank: null,
    shadows: 0.32,
    motes: [0.9, 1, 1],
    bubbles: [0.85, 0.97, 1],
    glow: 0.5,
    ink: "light",
  },
  kelp: {
    id: "kelp",
    label: "Kelp forest",
    skyTop: [0.42, 0.68, 0.55],
    skyBottom: [0.03, 0.17, 0.17],
    rays: 0.45,
    vignette: 0.45,
    fog: [0.08, 0.26, 0.24],
    fogNear: 4.5,
    fogFar: 13,
    ambientTop: [0.5, 0.66, 0.55],
    ambientBottom: [0.16, 0.2, 0.17],
    light: [1, 0.94, 0.78],
    specular: 0.35,
    shininess: 30,
    rim: [0.75, 0.95, 0.8],
    rimPower: 2.5,
    caustics: 0.4,
    wrap: 0.3,
    belly: 0.3,
    food: [0.86, 0.62, 0.3],
    foodGlow: 0,
    floor: "dunes",
    sand: [0.62, 0.58, 0.48],
    wireTank: null,
    shadows: 0.3,
    motes: [0.85, 0.95, 0.8],
    bubbles: [0.85, 0.97, 0.92],
    glow: 0.4,
    ink: "light",
  },
  deep: {
    id: "deep",
    label: "Deep sea",
    skyTop: [0.02, 0.06, 0.12],
    skyBottom: [0.0, 0.01, 0.02],
    rays: 0,
    vignette: 0.6,
    fog: [0.01, 0.03, 0.06],
    fogNear: 4.5,
    fogFar: 12,
    ambientTop: [0.1, 0.15, 0.25],
    ambientBottom: [0.03, 0.04, 0.07],
    light: [0.4, 0.55, 0.85],
    specular: 0.6,
    shininess: 60,
    rim: [0.3, 0.8, 1],
    rimPower: 2,
    caustics: 0,
    wrap: 0.2,
    belly: 0.12,
    food: [1, 0.85, 0.45],
    foodGlow: 0.9,
    floor: "dunes",
    sand: [0.13, 0.15, 0.2],
    wireTank: null,
    shadows: 0,
    motes: [0.75, 0.85, 0.95],
    bubbles: null,
    glow: 0.8,
    ink: "light",
  },
};
