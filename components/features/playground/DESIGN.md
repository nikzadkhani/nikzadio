# Playground design rules

The Playground is one section of nikzad.io, not a separate app. Every
experiment should look like a page of the same notebook: the frame is
identical everywhere, and only what sits inside the stage changes.

## Structure: separate pages, one frame

- Each experiment is its own route under `/playground/<slug>`. That gives it
  a link people can share, its own entry in the sitemap, and its own code
  bundle, so the 6 MB style model or the WebGL tank never loads on another
  page.
- It is not a single-page app with tabs. The experiments are heavy and
  unrelated, and a shell that kept them all mounted would cost every visitor
  the weight of all of them.
- Navigation still feels like one app: the site header stays put and Next.js
  swaps only the page content, with no full reload.
- No categories. Five experiments read best as one numbered list. Add groups
  only if the list passes about twelve.

## Who owns what

| Layer       | Owner           | What it is                                                                                            |
| ----------- | --------------- | ----------------------------------------------------------------------------------------------------- |
| Site chrome | the site        | Top nav, theme, fonts. Unchanged by the Playground.                                                   |
| Frame       | `playground/`   | Hub index, back link and number, title, lede, facts line, notes, previous and next.                   |
| Controls    | `playground/`   | `Stage`, `Dock`, `DockButton`, `StatChip` (a plain readout), `InfoCard` (a ruled note), `HowItWorks`. |
| Instrument  | each experiment | What is drawn inside the `Stage`: the grid, the canvas, the terminal text.                            |

An experiment page should only compose these pieces. If it needs a new kind
of control, add it to `primitives.tsx` so every experiment can use it, rather
than styling one locally.

## Type

- Inter for everything a person reads. Titles are semibold and tight, the
  same as the rest of the site.
- Mono only for things that are literally code or numbers that change:
  commands, file names, live readouts. Never for labels or decoration.
- No uppercase, letter-spaced labels inside the Playground. Write labels in
  sentence case.

## Colour

- Stone for all chrome, in light and dark.
- One accent, teal-700 (teal-400 in dark), and only for the single main
  action on a page and for a "this worked" readout.
- The instrument may use its own colours, inside the stage only: the lake's
  blues, the painting, the terminal's ANSI colours.

## Shape

- Hairlines, not boxes. Notes and asides are separated by a top rule, not
  put in cards.
- The stage is the only filled surface: 12px corners, a hairline border, no
  shadow. Anything nested inside it uses 8px corners or none.
- Pills are for buttons only (the dock, matching the site nav). Readouts and
  labels are plain text.
- No fake window chrome (traffic-light dots), no gradients, no glow, no
  illustrations standing in for the real thing.

## Motion

- The instrument is the only thing that moves on its own. The frame never
  animates in: no fade or stagger on load, because people come here to use
  something, not to watch the page arrive.
- Feedback motion is small and fast: 150ms, `cubic-bezier(0.2, 0, 0, 1)`,
  colour and up to 4px of movement. Use the `motion` class string from
  `primitives.tsx` so every control moves the same way.
- Hub rows: on hover or keyboard focus the title underlines and the arrow
  moves 4px. No lift, no shadow.
- No page transitions. Moving between experiments swaps the content at once.
- Loading: the stage keeps its final size from the first paint, so nothing
  jumps. Show progress as a thin bar plus plain words with real numbers
  ("Downloading the painter, 3 of 6 MB"), never a spinner or a shimmer.
- `prefers-reduced-motion`: frame transitions are off. An experiment that
  animates by itself should start still and wait for a press, or move at a
  calm pace with no flashing. Motion that a person starts (Train, Feed)
  still runs.

## Copy

- First person, plain, specific. Say what it is, when it was built and what
  to do: "In 2021 I wrote a Q-learning agent…". Avoid "Pick one and play",
  "explore", "dive in" and other filler.
- Facts under the lede are short and true: what it runs on, how big it is,
  where the original code lives.
