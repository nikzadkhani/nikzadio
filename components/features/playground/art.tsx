// Small drawings for the hub cards, so each card shows what the experiment
// is before anyone opens it. Pure SVG: no images to load or keep updated.

import type { ArtKind } from "./registry";

export function ExperimentArt({ kind }: { kind: ArtKind }) {
  const Art = ART[kind];
  return (
    <svg
      viewBox="0 0 320 200"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full"
      aria-hidden
    >
      <Art />
    </svg>
  );
}

const ART: Record<ArtKind, () => React.JSX.Element> = {
  lake: Lake,
  paint: Paint,
  terminal: Terminal,
  tank: Tank,
  chess: ChessArt,
};

function Lake() {
  // A 4x4 lake: brighter ice is worth more, dark squares are holes, and the
  // teal line is the route the agent learned.
  const holes = new Set(["1,1", "3,1", "3,2", "0,3"]);
  const value = (x: number, y: number) => 0.25 + ((x + y) / 6) * 0.75;
  const cells: React.JSX.Element[] = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const hole = holes.has(`${x},${y}`);
      cells.push(
        <rect
          key={`${x}-${y}`}
          x={88 + x * 37}
          y={28 + y * 37}
          width={33}
          height={33}
          rx={7}
          fill={hole ? "#1c1917" : "#38bdf8"}
          fillOpacity={hole ? 0.9 : value(x, y)}
        />
      );
    }
  }
  const c = (i: number) => 104.5 + i * 37;
  const r = (i: number) => 44.5 + i * 37;
  return (
    <>
      {cells}
      <polyline
        points={`${c(0)},${r(0)} ${c(1)},${r(0)} ${c(2)},${r(0)} ${c(2)},${r(1)} ${c(2)},${r(2)} ${c(2)},${r(3)} ${c(3)},${r(3)}`}
        fill="none"
        stroke="#0f766e"
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={c(0)} cy={r(0)} r={7} fill="#0f766e" />
      <path
        d={`M${c(3) - 4} ${r(3) + 8} V${r(3) - 10} l12 5 -12 5`}
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </>
  );
}

function Paint() {
  // Swirling strokes in the colours of The Starry Night.
  return (
    <>
      <rect width="320" height="200" fill="#1e3a8a" />
      <path
        d="M-10 150 C60 110 110 170 170 130 S280 90 330 120 V210 H-10Z"
        fill="#1e40af"
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <path
          key={i}
          d={`M${-20 + i * 8} ${60 + i * 18} C${60 + i * 6} ${20 + i * 16} ${130 - i * 4} ${100 + i * 10} ${200 + i * 6} ${50 + i * 18} S${300} ${40 + i * 14} ${340} ${70 + i * 16}`}
          fill="none"
          stroke={["#93c5fd", "#bfdbfe", "#60a5fa", "#dbeafe", "#3b82f6"][i]}
          strokeWidth={5 - i * 0.6}
          strokeLinecap="round"
          opacity={0.85}
        />
      ))}
      <circle cx="250" cy="48" r="22" fill="#fde047" />
      <circle
        cx="250"
        cy="48"
        r="32"
        fill="none"
        stroke="#fef08a"
        strokeWidth="4"
        strokeDasharray="6 8"
      />
      <circle cx="70" cy="40" r="9" fill="#fef9c3" />
      <circle cx="150" cy="30" r="6" fill="#fef9c3" />
      <path
        d="M40 200 C48 150 52 110 62 80 C70 110 74 150 84 200Z"
        fill="#14532d"
      />
    </>
  );
}

function Terminal() {
  // A terminal window running curl, with a Wordle row under it.
  const tiles = ["#16a34a", "#ca8a04", "#57534e", "#16a34a", "#16a34a"];
  return (
    <>
      <rect x="40" y="26" width="240" height="150" rx="14" fill="#0c0a09" />
      <circle cx="58" cy="42" r="4" fill="#ef4444" />
      <circle cx="72" cy="42" r="4" fill="#f59e0b" />
      <circle cx="86" cy="42" r="4" fill="#22c55e" />
      <text
        x="58"
        y="74"
        fill="#a8a29e"
        fontFamily="ui-monospace, monospace"
        fontSize="13"
      >
        <tspan fill="#2dd4bf">$</tspan> curl nikzad.io/wordle
      </text>
      {tiles.map((fill, i) => (
        <rect
          key={i}
          x={58 + i * 34}
          y={92}
          width={28}
          height={28}
          rx={4}
          fill={fill}
        />
      ))}
      {tiles.map((_, i) => (
        <rect
          key={`e${i}`}
          x={58 + i * 34}
          y={126}
          width={28}
          height={28}
          rx={4}
          fill="none"
          stroke="#44403c"
          strokeWidth={1.5}
        />
      ))}
    </>
  );
}

function Tank() {
  // Water, a few fish and bubbles.
  const fish = (
    x: number,
    y: number,
    s: number,
    fill: string,
    flip = false
  ) => (
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`}>
      <ellipse cx="0" cy="0" rx="18" ry="9" fill={fill} />
      <path d="M16 0 L30 -9 L30 9Z" fill={fill} />
      <circle cx="-9" cy="-2" r="2" fill="#0c0a09" />
    </g>
  );
  return (
    <>
      <defs>
        <linearGradient id="pg-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#99f6e4" />
          <stop offset="1" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill="url(#pg-water)" />
      <path
        d="M0 182 C60 172 120 190 180 180 S280 172 320 182 V200 H0Z"
        fill="#d6d3d1"
      />
      <path
        d="M60 182 C56 150 70 130 62 100"
        stroke="#15803d"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M260 184 C266 156 252 140 262 116"
        stroke="#166534"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      {fish(120, 80, 1.1, "#fb923c")}
      {fish(200, 118, 0.9, "#facc15", true)}
      {fish(150, 140, 0.7, "#f472b6")}
      {[0, 1, 2].map((i) => (
        <circle
          key={i}
          cx={96 - i * 4}
          cy={60 - i * 16}
          r={3 + i}
          fill="none"
          stroke="#f0fdfa"
          strokeWidth="1.5"
        />
      ))}
    </>
  );
}

function ChessArt() {
  // A corner of a board with a knight, a pawn and a teal arrow for "the move I'd play".
  const squares: React.JSX.Element[] = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 6; x++) {
      squares.push(
        <rect
          key={`${x}-${y}`}
          x={70 + x * 30}
          y={40 + y * 30}
          width={30}
          height={30}
          fill={(x + y) % 2 ? "#a8a29e" : "#e7e5e4"}
        />
      );
    }
  }
  return (
    <>
      <rect x="66" y="36" width="188" height="128" rx="10" fill="#78716c" />
      {squares}
      <text x="85" y="154" textAnchor="middle" fontSize="26" fill="#1c1917">
        ♞
      </text>
      <text
        x="205"
        y="64"
        textAnchor="middle"
        fontSize="24"
        fill="#fafaf9"
        stroke="#1c1917"
        strokeWidth="0.8"
      >
        ♟
      </text>
      <path
        d="M85 126 L85 70 L108 70"
        fill="none"
        stroke="#0f766e"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M103 61 L113 70 L103 79"
        fill="none"
        stroke="#0f766e"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  );
}
