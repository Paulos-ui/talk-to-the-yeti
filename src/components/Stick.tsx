"use client";

import { useRef, useState } from "react";

/** A thumb stick for touch screens. Keyboards use WASD or the arrows. */
export function Stick({ move }: { move: (x: number, y: number) => void }) {
  const base = useRef<HTMLDivElement>(null);
  const finger = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const follow = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId || !base.current) return;
    const box = base.current.getBoundingClientRect();
    // Hidden mid-drag, when a phone turns sideways for example.
    if (!box.width) return release(e);
    const reach = box.width * 0.38;
    let x = (e.clientX - box.left - box.width / 2) / reach;
    let y = (e.clientY - box.top - box.height / 2) / reach;
    const far = Math.hypot(x, y);
    if (far > 1) { x /= far; y /= far; }
    setKnob({ x: x * reach, y: y * reach });
    if (far < 0.14) move(0, 0);
    else move(x, -y);
  };
  const release = (e: React.PointerEvent) => {
    if (finger.current !== e.pointerId) return;
    finger.current = null;
    setKnob({ x: 0, y: 0 });
    move(0, 0);
  };

  return (
    <div
      ref={base} className="stick" aria-hidden="true"
      onPointerDown={(e) => { finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); follow(e); }}
      onPointerMove={follow} onPointerUp={release} onPointerCancel={release}
    >
      <span style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
    </div>
  );
}
