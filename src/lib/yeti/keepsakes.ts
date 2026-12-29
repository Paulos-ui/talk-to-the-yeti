/**
 * Things frozen in the snow around him. Each one belongs to one of the weak
 * spots, but the browser never knows which weak spot is in play this round.
 */
export const KEEPSAKES = {
  brother: "an old letter",
  soup: "a pot of soup",
  singing: "a gramophone",
  birthday: "a birthday cake",
  small: "a step stool",
  dark: "a lantern",
  snowman: "a snowman's head",
  retire: "a pillow",
} as const;

export type KeepsakeId = keyof typeof KEEPSAKES;

export function isKeepsake(value: unknown): value is KeepsakeId {
  return typeof value === "string" && Object.hasOwn(KEEPSAKES, value);
}
