import { describe, expect, it } from "vitest";
import { pickVoice } from "@/lib/voice/aloud";

const v = (name: string, lang = "en-US", localService = true) => ({ name, lang, localService });

describe("choosing his voice", () => {
  it("prefers a deep voice over the first one listed", () => {
    expect(pickVoice([v("Microsoft Zira Desktop"), v("Microsoft David Desktop")])?.name).toBe("Microsoft David Desktop");
  });
  it("only speaks English, and falls back to any English voice", () => {
    expect(pickVoice([v("Daniel", "fr-FR"), v("Samantha")])?.name).toBe("Samantha");
    expect(pickVoice([v("Thomas", "fr-FR")])).toBeUndefined();
    expect(pickVoice([])).toBeUndefined();
  });
  it("prefers a voice that lives on the device", () => {
    expect(pickVoice([v("Mark Online", "en-US", false), v("Microsoft Mark")])?.name).toBe("Microsoft Mark");
  });
});
