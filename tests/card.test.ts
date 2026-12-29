import { describe, expect, it } from "vitest";
import { wrap } from "@/lib/share/card";

const fits = (line: string) => line.length <= 12;

describe("the words on the card", () => {
  it("wraps at words and keeps them all when there is room", () => {
    expect(wrap("I brought you some hot soup", fits, 5)).toEqual(["I brought", "you some hot", "soup"]);
  });
  it("ends with an ellipsis when it runs out of room", () => {
    const lines = wrap("one two three four five six seven eight", fits, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1]!.endsWith("…")).toBe(true);
    expect(lines.every(fits)).toBe(true);
  });
  it("copes with nothing and with one giant word", () => {
    expect(wrap("", fits, 3)).toEqual([]);
    expect(wrap("aaaaaaaaaaaaaaaaaaaa", fits, 3)).toEqual(["aaaaaaaaaaaaaaaaaaaa"]);
  });
});
