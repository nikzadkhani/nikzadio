// Turns the ANSI-coloured text that /terminal and /wordle send to curl into
// styled pieces the web terminal can draw. Only the SGR codes those routes
// use are understood; anything else is ignored rather than printed.

export type Segment = {
  text: string;
  bold?: boolean;
  dim?: boolean;
  fg?: string;
  bg?: string;
};

// Colours tuned for a dark stone terminal.
const FG: Record<number, string> = {
  30: "#0c0a09",
  31: "#f87171",
  32: "#4ade80",
  33: "#facc15",
  34: "#60a5fa",
  35: "#e879f9",
  36: "#22d3ee",
  37: "#e7e5e4",
  90: "#78716c",
  97: "#fafaf9",
};

export const BG: Record<number, string> = {
  40: "#0c0a09",
  41: "#dc2626",
  42: "#16a34a",
  43: "#ca8a04",
  44: "#2563eb",
  45: "#c026d3",
  46: "#0891b2",
  47: "#d6d3d1",
  100: "#57534e",
};

// ESC [ params m
const SGR = /\x1b\[([0-9;]*)m/g;

export function parseAnsi(input: string): Segment[] {
  const out: Segment[] = [];
  let style: Omit<Segment, "text"> = {};
  let last = 0;

  const push = (text: string) => {
    if (!text) return;
    const prev = out[out.length - 1];
    if (prev && sameStyle(prev, style)) prev.text += text;
    else out.push({ text, ...style });
  };

  SGR.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = SGR.exec(input)) !== null) {
    push(input.slice(last, m.index));
    last = m.index + m[0].length;
    const codes = m[1] === "" ? [0] : m[1].split(";").map(Number);
    for (const code of codes) {
      if (code === 0) style = {};
      else if (code === 1) style = { ...style, bold: true };
      else if (code === 2) style = { ...style, dim: true };
      else if (code === 22) style = { ...style, bold: false, dim: false };
      else if (code === 39) style = { ...style, fg: undefined };
      else if (code === 49) style = { ...style, bg: undefined };
      else if (FG[code]) style = { ...style, fg: FG[code] };
      else if (BG[code]) style = { ...style, bg: BG[code] };
    }
  }
  push(input.slice(last));
  return out;
}

function sameStyle(a: Omit<Segment, "text">, b: Omit<Segment, "text">) {
  return (
    !!a.bold === !!b.bold &&
    !!a.dim === !!b.dim &&
    a.fg === b.fg &&
    a.bg === b.bg
  );
}

/** Text with every escape code removed, e.g. for copying. */
export function stripAnsi(input: string): string {
  return input.replace(SGR, "");
}
