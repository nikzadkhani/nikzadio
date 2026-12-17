import type { World } from "./sim";

/** the sand line, a little under the lowest a fish can swim */
export function floorY(world: World): number {
  return -world.box.y - 0.12;
}

/** gentle sand dunes; flatter in the middle of the tank */
export function duneHeight(x: number, z: number): number {
  const edge = Math.min(1, (x * x) / 9 + (z * z) / 6);
  return (
    (0.035 + 0.05 * edge) * Math.sin(x * 1.3 + z * 0.4) +
    0.03 * Math.sin(z * 2.1 - x * 0.7) +
    0.015 * Math.sin(x * 3.7 + z * 2.9)
  );
}
