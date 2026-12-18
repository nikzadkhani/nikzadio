# Playground design rules

The Playground is one section of nikzad.io, not a separate app. Every
experiment should look like a page of the same notebook: the frame is
identical everywhere, and only what sits inside the stage changes.

## Structure: a home page section, one page per game

- The Playground is a section of the home page, like Experience and Skills.
  The nav's Playground pill scrolls to it, and `/playground` redirects there.
- Each game is its own route under `/playground/<slug>`. That gives it a
  link people can share, its own entry in the sitemap, and its own code
  bundle, so the 6 MB style model or the WebGL tank never loads on another
  page.
- Moving between the home page and a game never reloads the page: the site
  header stays put and Next.js swaps only the page content. A game's back
  link returns to the Playground section, and the Playground pill stays lit
  while a game is open.
- Games keep their wider frame (`playground-bleed`). The section on the home
  page sits in the same column as everything else there.
- The section is a gallery: a real screenshot of each experiment, its name and
  one line. No numbers, categories, tags or arrows. Add groups only if the
  list passes about twelve.
- Hub pictures live in `public/playground/previews/<slug>.jpg`, 1200×900.
  Boards and grids sit whole on stone-100; photos and screens fill the
  frame. Take them from the real page, never draw a stand-in.
- Every page links its code in one place: pass `source` to the shell and it
  shows "Code on GitHub ↗" at the top right, across from the back link. A
  page with its own repo links that repo; any other page links its folder
  in this repo. Don't repeat the link in the notes. Hub
  tiles carry no code link, because each tile is already one link.

## Who owns what

| Layer       | Owner           | What it is                                                                                                          |
| ----------- | --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Site chrome | the site        | Top nav, theme, fonts. Unchanged by the Playground.                                                                 |
| Frame       | `playground/`   | Home page section, back link, code link, title, lede, notes, previous and next.                                     |
| Controls    | `playground/`   | `PlayCard`, `ActionButton`, `IconButton`, `Toggle`, `Choice`, `ChoiceSelect`, `Readouts`, `InfoCard`, `HowItWorks`. |
| Instrument  | each experiment | What is drawn inside the `Stage`: the grid, the canvas, the terminal text.                                          |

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
- Buttons match the home page: the one main action is filled stone-900
  (stone-100 in dark), the rest are stone-100 with a hairline border.
- One accent, teal-700 (teal-400 in dark), for a "this worked" readout and
  focus rings. Never for a button.
- The instrument may use its own colours, inside the stage only: the lake's
  blues, the painting, the terminal's ANSI colours.

## Shape

- Hairlines, not boxes. Notes and asides are separated by a top rule, not
  put in cards.
- The stage is the only filled surface: 12px corners, a hairline border, no
  shadow. Anything nested inside it uses 8px corners or none.
- Controls live inside the game's `PlayCard`, never in a loose row under
  it. See "Controls" below. Readouts and labels are plain text.
- No fake window chrome (traffic-light dots), no gradients, no glow, no
  illustrations standing in for the real thing.

## Motion

- The instrument is the only thing that moves on its own. The frame never
  animates in: no fade or stagger on load, because people come here to use
  something, not to watch the page arrive.
- Feedback motion is small and fast: 150ms, `cubic-bezier(0.2, 0, 0, 1)`,
  colour and up to 4px of movement. Use the `motion` class string from
  `primitives.tsx` so every control moves the same way.
- Hub tiles: on hover or keyboard focus the title underlines. The picture
  stays still. No lift, no shadow.
- No page transitions. Moving between experiments swaps the content at once.
- Loading: the stage keeps its final size from the first paint, so nothing
  jumps. Show progress as a thin bar and a few plain words
  ("Mixing the paints…"), never a spinner or a shimmer.
- `prefers-reduced-motion`: frame transitions are off. An experiment that
  animates by itself should start still and wait for a press, or move at a
  calm pace with no flashing. Motion that a person starts (Train, Feed)
  still runs.

## Copy

Write the way I'd describe it to a friend who just opened the page. The
reader knows nothing about how we built it, so the page says what the
thing is and how to play with it, and nothing about our choices.

- First person, plain, short. "An agent that learns to cross a frozen
  lake", "Draw holes in the ice".
- No dates and no history. No years, no old versus new, no "my 2021 X" or
  "my solver". Name a thing by what it is ("letter frequency", "minimax").
  The "Code on GitHub" link is the only place the history lives.
- Lede: what it is and what to do, in one or two sentences.
- Hub line: one sentence, same idea.
- "How it works" explains the mechanism (the agent learns by trial and
  reward), never why we picked it or what we fixed along the way.
- Cut any line that answers a worry only we had: privacy, uploads,
  servers, cost, upkeep, file size, load time, accuracy scores, bugs found.
  Test: would a visitor with no context have asked this?
- No "X, not Y", "no X, no Y" or "isn't X, it's Y". Say the positive thing.
- No lists of three for rhythm, no fragments joined by semicolons or
  dashes, no stat strings like "56% · 83% · 1.2 MB".
- No stock words: seamless, effortless, delightful, simply, just, explore,
  dive in, journey.
- No facts row under the lede. If a fact matters, it goes in a sentence.

## Controls

Every game sits in a `PlayCard` (`controls.tsx`): one surface with the game
on the left and a 16rem rail of controls on the right. Under `lg` the rail
moves under the game, still inside the card. The old `Stage` + `Dock` pair
is deprecated and goes away once every page has moved.

Pick the control by what it does, so each kind looks different:

| It…                              | Use                                  | Looks like                    |
| -------------------------------- | ------------------------------------ | ----------------------------- |
| does something once              | `ActionButton`                       | small rounded rectangle       |
| does something known by a symbol | `IconButton` (flag to resign, pause) | 32px square, tooltip = label  |
| is a setting that is on or off   | `Toggle`                             | name with a switch beside it  |
| picks one of two to four         | `Choice`                             | segmented control             |
| picks one of five or more        | `ChoiceSelect`                       | native dropdown               |
| shows a live number              | `Readouts`                           | label left, mono number right |

- One `primary` ActionButton per game: the thing to press first. Everything
  else is `secondary`, or `quiet` for small undo-like actions.
- A setting that changes the look of the whole game is a choice, not a
  switch. The aquarium's Original is a theme, next to Reef, Kelp and Deep
  sea.
- Order the rail: the main action first, then choices, then switches under
  a "Show" group, then readouts at the bottom (or the top, when the score is
  the point, as in chess).
- Write labels as short plain names. A switch names the thing it shows
  ("Shark", "Sounds"), not a command ("Show shark").
- Games that listen for keys call `isControlKeyTarget(event.target)` first
  and return early when it's true, so arrow keys in a `Choice` never also
  steer the game. `Choice` stops its own arrow keys from bubbling too.
- Preview builds have `/playground/controls`, which shows the old rows next
  to the new card. It 404s on the live site.
