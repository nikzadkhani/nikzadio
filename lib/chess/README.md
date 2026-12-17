# Chess bot

The bot on `/playground/chess` is a Maia net fine-tuned on my chess.com games. It runs in the page with no dependencies.

## Files

- `maia.ts` parses the model file and runs one forward pass.
- `encode.ts` turns the last 8 positions into the 112 input planes.
- `policy-index.ts` lists the 1858 moves the policy head scores.
- `bot.ts` turns logits into legal moves and samples one at `BOT_TEMPERATURE`.
- `model.ts` names the model file. It's the one line to change when the model changes.
- `model-cache.ts` keeps the file in the browser's Cache Storage, so repeat visits skip the download.
- `use-maia.ts` loads the file and runs the net.
- `book.ts` reads the opening book: which positions I reached in my first 20 plies, and what I played in the ones I had at least twice. `use-book.ts` loads it.
- `sounds.ts` plays the move, capture, check and game-end sounds with the Web Audio API, so there are no sound files.

## Rebuilding the opening book

Export the games as one PGN and run:

```
python scripts/chess/build_book.py games.pgn khanini17 book.bin
```

It needs `python-chess`. Name the output `khanini17-book-<first 10 hex of its sha256>.bin`, put it in `public/chess/`, delete the old one, and change `BOOK` in `book.ts` and the counts in `__tests__/book.test.ts`.

The file is a Bloom filter of every position reached by ply 20 (1% false positives), followed by a table of move counts for positions where I was to move in at least two games. Positions are keyed by the board, side to move and castling rights, hashed with 32-bit FNV-1a.

## Swapping in a new model

Any Maia-1 style net (6 SE-ResNet blocks, 64 filters, SE width 8, conv policy head) works. To swap one in:

1. Fold batch norm into each conv's weights and bias.
2. Write the weights as little-endian float16, in this order:
   - input conv `w[64,112,3,3]`, `b[64]`
   - for each of the 6 blocks: `c1.w`, `c1.b`, `c2.w`, `c2.b`, `se1.w[8,64]`, `se1.b[8]`, `se2.w[128,8]`, `se2.b[128]`
   - policy conv 1: `w[64,64,3,3]`, `b[64]`
   - policy conv 2: `w[80,64,3,3]`, `b[80]`
3. Append the uint16 gather map: 1858 indices into the 80×8×8 policy planes.
4. Put the file in `public/chess/` as `khanini17-<first 10 hex of its sha256>.bin`, delete the old one, and change `MODEL` in `model.ts`. The new name is a new cache key, so returning visitors download it once and the old copy is dropped.
5. Regenerate `__tests__/fixtures.json` with reference logits from the training framework.

`parseMaia` throws if the file isn't exactly this size. In that case the page shows "I couldn't load my brain." instead of playing nonsense.

The encoder leaves the repetition planes empty because training did too. Keep that in step with whatever produced the weights.

A different architecture, such as Maia-2, needs its own forward pass in place of `maia.ts`.
