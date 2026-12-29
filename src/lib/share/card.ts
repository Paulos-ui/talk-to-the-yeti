/** The picture you keep from a round: the last thing you saw, your best line and what he said back. */
export interface CardWords { you: string; him: string; melted: boolean }

const WIDTH = 1200;
const HEIGHT = 675;
const INK = "#1d2350";
const face = (size: number) => `800 ${size}px "Shantell Sans", sans-serif`;

/** Breaks text into lines that fit, and ends with an ellipsis if there is too much. */
export function wrap(text: string, fits: (line: string) => boolean, most: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word;
    if (!line || fits(longer)) { line = longer; continue; }
    lines.push(line);
    line = word;
  }
  if (line) lines.push(line);
  if (lines.length <= most) return lines;
  const kept = lines.slice(0, most);
  let last = `${kept[most - 1]}…`;
  while (!fits(last) && last.includes(" ")) last = `${last.slice(0, last.lastIndexOf(" "))}…`;
  kept[most - 1] = last;
  return kept;
}

function bubble(c: CanvasRenderingContext2D, name: string, text: string, color: string, left: boolean, bottom: number): number {
  const size = 32;
  c.font = face(size);
  const lines = wrap(text, (l) => c.measureText(l).width <= 500, 4);
  const wide = Math.max(c.measureText(name).width * 0.7, ...lines.map((l) => c.measureText(l).width)) + 56;
  const high = lines.length * 40 + 68;
  const x = left ? 40 : WIDTH - 40 - wide;
  const y = bottom - high;
  c.beginPath();
  c.roundRect(x, y, wide, high, [30, 38, 26, 42]);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 7;
  c.strokeStyle = INK;
  c.stroke();
  c.fillStyle = INK;
  c.textAlign = "left";
  c.font = face(22);
  c.fillText(name, x + 28, y + 36);
  c.font = face(size);
  lines.forEach((l, i) => c.fillText(l, x + 28, y + 76 + i * 40));
  return y;
}

export async function drawCard(scene: HTMLCanvasElement, words: CardWords): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext("2d")!;
  // Fill the card with the scene, keeping the top where his face is.
  const scale = Math.max(WIDTH / scene.width, HEIGHT / scene.height);
  c.drawImage(scene, (WIDTH - scene.width * scale) / 2, (HEIGHT - scene.height * scale) * 0.25, scene.width * scale, scene.height * scale);

  c.lineJoin = "round";
  c.textAlign = "left";
  c.strokeStyle = INK;
  c.fillStyle = words.melted ? "#ffc02e" : "#fff";
  c.font = face(76);
  c.lineWidth = 20;
  // Two short lines on the left, so his face stays clear.
  for (const [i, line] of (words.melted ? ["I melted", "the yeti"] : ["The yeti", "froze me"]).entries()) {
    c.strokeText(line, 40, 96 + i * 76);
    c.fillText(line, 40, 96 + i * 76);
  }

  if (words.you) bubble(c, "Me", words.you, "#ffd163", true, HEIGHT - 40);
  if (words.him) bubble(c, "Lofi", words.him, "#ffffff", false, words.you ? HEIGHT - 230 : HEIGHT - 40);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The picture could not be made."))), "image/png"));
}

/** Opens the phone's share sheet where there is one, and saves the file everywhere else. */
export async function shareCard(card: Blob, text: string): Promise<void> {
  const file = new File([card], "talk-to-the-yeti.png", { type: "image/png" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text });
      return;
    } catch (error) {
      if ((error as Error).name === "AbortError") return;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(card);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
