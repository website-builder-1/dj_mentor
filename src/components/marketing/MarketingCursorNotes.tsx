import { useEffect, useRef, useState } from "react";

type CursorNote = {
  id: number;
  x: number;
  y: number;
  size: number;
  driftX: number;
  driftY: number;
  rotate: number;
  duration: number;
  color: string;
  glyph: "eighth" | "double" | "quarter";
};

const NOTE_PALETTE = ["#050607", "#133b8f", "#0d7a62"];

function NoteGlyph({ glyph }: { glyph: CursorNote["glyph"] }) {
  if (glyph === "double") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <ellipse cx="6.8" cy="16.8" rx="3.7" ry="2.7" transform="rotate(-18 6.8 16.8)" fill="currentColor" />
        <ellipse cx="15.8" cy="13.9" rx="3.7" ry="2.7" transform="rotate(-18 15.8 13.9)" fill="currentColor" />
        <rect x="9.1" y="5.2" width="2.1" height="11.2" rx="1.05" fill="currentColor" />
        <rect x="18.1" y="4.1" width="2.1" height="10.1" rx="1.05" fill="currentColor" />
        <path d="M10.1 5.7 19 4.4V7.2L10.1 8.5Z" fill="currentColor" />
      </svg>
    );
  }

  if (glyph === "quarter") {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <ellipse cx="8" cy="17.2" rx="4.1" ry="3" transform="rotate(-18 8 17.2)" fill="currentColor" />
        <rect x="10.5" y="4.2" width="2.25" height="12.3" rx="1.125" fill="currentColor" />
        <path d="M11.6 4.8 18 3.7V6.2L11.6 7.3Z" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <ellipse cx="8" cy="17.2" rx="4.1" ry="3" transform="rotate(-18 8 17.2)" fill="currentColor" />
      <rect x="10.5" y="4.2" width="2.25" height="12.3" rx="1.125" fill="currentColor" />
      <path d="M11.6 4.8 18.3 3.6V6.2L11.6 7.4Z" fill="currentColor" />
      <path d="M18.3 3.6C21.1 4.8 21.6 7.2 20 9.4 18.8 8.3 17.8 7.5 16 7V4.8C16.9 4.5 17.7 4.1 18.3 3.6Z" fill="currentColor" />
    </svg>
  );
}

export function MarketingCursorNotes() {
  const [notes, setNotes] = useState<CursorNote[]>([]);
  const lastSpawnAtRef = useRef(0);
  const nextIdRef = useRef(1);
  const cleanupTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducedMotion.matches) {
      return;
    }

    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType && event.pointerType !== "mouse") {
        return;
      }

      const now = performance.now();
      if (now - lastSpawnAtRef.current < 80) {
        return;
      }
      lastSpawnAtRef.current = now;

      const note: CursorNote = {
        id: nextIdRef.current++,
        x: event.clientX + 10 + (Math.random() * 8 - 4),
        y: event.clientY + 8 + (Math.random() * 8 - 4),
        size: 34 + Math.round(Math.random() * 4),
        driftX: Math.round(Math.random() * 34 - 17),
        driftY: -(30 + Math.round(Math.random() * 34)),
        rotate: Math.round(Math.random() * 24 - 12),
        duration: 900 + Math.round(Math.random() * 420),
        color: NOTE_PALETTE[Math.floor(Math.random() * NOTE_PALETTE.length)] ?? NOTE_PALETTE[0],
        glyph: (["eighth", "double", "quarter"] as const)[Math.floor(Math.random() * 3)] ?? "eighth",
      };

      setNotes((current) => [...current.slice(-10), note]);

      const timeoutId = window.setTimeout(() => {
        setNotes((current) => current.filter((entry) => entry.id !== note.id));
        cleanupTimersRef.current = cleanupTimersRef.current.filter((entry) => entry !== timeoutId);
      }, note.duration + 120);

      cleanupTimersRef.current.push(timeoutId);
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      cleanupTimersRef.current.forEach((timeoutId) => window.clearTimeout(timeoutId));
      cleanupTimersRef.current = [];
    };
  }, []);

  return (
    <div className="marketing-note-trail" aria-hidden="true">
      {notes.map((note) => (
        <span
          key={note.id}
          className="marketing-note"
          style={{
            left: `${note.x}px`,
            top: `${note.y}px`,
            width: `${note.size}px`,
            height: `${note.size}px`,
            color: note.color,
            ["--note-drift-x" as string]: `${note.driftX}px`,
            ["--note-drift-y" as string]: `${note.driftY}px`,
            ["--note-rotate" as string]: `${note.rotate}deg`,
            ["--note-duration" as string]: `${note.duration}ms`,
          }}
        >
          <NoteGlyph glyph={note.glyph} />
        </span>
      ))}
    </div>
  );
}
