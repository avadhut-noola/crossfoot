import { Dices } from "lucide-react";
import { useEffect, useState } from "react";
import { calm } from "./calm.ts";
import { Button } from "./ui.tsx";

/** Short enough for one line on a 320 px phone. The first and last are about the example. */
const LINES = [
  "Psst. This one is off by ₹900.",
  "₹900 buys a lot of chai.",
  "Trust people. Check totals.",
  "Crossfoot: add it up two ways.",
  "No calculators were harmed.",
  "Told you. Still off by ₹900.",
];
const SETTLE_MS = 700;
const FRAME_MS = 40;

/** Digits where the text has not settled yet. Spaces stay, so words keep their shape. */
const jumble = (line: string, settled: number) =>
  line.slice(0, settled) +
  line.slice(settled).replace(/\S/g, () => `${Math.floor(Math.random() * 10)}`);

/** A small joke above the headline. Digits settle into words, once per press. */
export function Aside() {
  const [index, setIndex] = useState(0);
  const [settled, setSettled] = useState(0);
  const line = LINES[index] ?? "";

  useEffect(() => {
    if (calm()) return setSettled(line.length);
    const start = performance.now();
    const timer = setInterval(() => {
      const next = Math.floor(((performance.now() - start) / SETTLE_MS) * line.length);
      setSettled(next);
      if (next >= line.length) clearInterval(timer);
    }, FRAME_MS);
    return () => clearInterval(timer);
  }, [line]);

  return (
    <Button
      look="quiet"
      icon={Dices}
      className="aside"
      onClick={() => {
        setSettled(0);
        setIndex((index + 1) % LINES.length);
      }}
    >
      <span className="aside-text">
        <span className="joke" aria-hidden="true">
          <span className="joke-width">{line}</span>
          <span className="jumble">{jumble(line, settled)}</span>
        </span>
        <span className="visually-hidden" aria-live="polite">
          {line}
        </span>
        <span className="again">Press for another</span>
      </span>
    </Button>
  );
}
