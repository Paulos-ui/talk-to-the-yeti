import { beforeAll, describe, expect, it } from "vitest";
import { ROUND_LIFETIME_MS, returnTicket, seal, secretText, sha256, spendTicket, TicketError, transcriptOf, unseal, type RoundState } from "@/lib/round/seal";
import { NEW_SCORE } from "@/lib/yeti/rules";

const state: RoundState = {
  roundId: "ab".repeat(16), weakSpotId: "soup", salt: "s".repeat(32), openedAt: 1_000_000, score: NEW_SCORE,
  history: [{ player: "Hello", yeti: "No." }], onChain: false,
};

beforeAll(() => { process.env.ROUND_SECRET = "test-only-".repeat(5); });

describe("round ticket", () => {
  it("comes back unchanged", () => expect(unseal(seal(state), 1_000_001)).toEqual(state));
  it("does not leak the secret", () => {
    const ticket = seal(state);
    expect(ticket).not.toContain("soup");
    expect(Buffer.from(ticket, "base64url").toString("latin1")).not.toContain("soup");
  });
  it("rejects any edit", () => {
    const raw = Buffer.from(seal(state), "base64url");
    for (const i of [0, 13, 30, raw.length - 1]) {
      const bad = Buffer.from(raw);
      bad[i] = bad[i]! ^ 1;
      expect(() => unseal(bad.toString("base64url"), 1_000_001)).toThrow(TicketError);
    }
  });
  it("rejects junk and expired rounds", () => {
    for (const junk of ["", "abc", null, {}, "x".repeat(30_000)]) expect(() => unseal(junk)).toThrow(TicketError);
    expect(() => unseal(seal(state), state.openedAt + ROUND_LIFETIME_MS + 1)).toThrow(/expired/);
  });
  it("works once, and again only after a failed turn hands it back", () => {
    const ticket = seal(state);
    expect(spendTicket(ticket)).toBe(true);
    expect(spendTicket(ticket)).toBe(false);
    returnTicket(ticket);
    expect(spendTicket(ticket)).toBe(true);
  });
});

it("hashes match what the contract computes", () => {
  expect(sha256("abc").toString("hex")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  expect(sha256(secretText(state, "spot"))).toHaveLength(32);
  expect(transcriptOf(state)).toBe(JSON.stringify({ round: state.roundId, talk: [["Hello", "No."]] }));
});
