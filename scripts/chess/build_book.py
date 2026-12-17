"""Build public/chess/<user>-book-<hash>.bin from a chess.com PGN export.

Usage: python build_book.py games.pgn khanini17 out.bin

The file holds two things the chess page reads in lib/chess/book.ts:
  - a Bloom filter of every position the player reached in the first MAX_PLY plies,
    so the page can tell when a game leaves positions they've seen;
  - for positions where the player was to move in 2+ games, how often they played each move.

Positions are keyed by "<board> <turn> <castling>" (FEN without en passant or clocks),
hashed with 32-bit FNV-1a. Layout, little endian:
  "NKB1" | u32 bloom bits | u8 hashes | u8 max ply | u32 table entries | bloom bytes |
  entries sorted by hash: u32 hash, u8 move count, then per move: u16 move, u16 times
  where move = from | to << 6 | promo << 12 (promo 0 none, 1 n, 2 b, 3 r, 4 q).
"""
import collections, math, struct, sys
import chess, chess.pgn

MAX_PLY = 20
FP_RATE = 0.01
MIN_GAMES = 2
PROMO = {None: 0, chess.KNIGHT: 1, chess.BISHOP: 2, chess.ROOK: 3, chess.QUEEN: 4}


def fnv1a(s, h=0x811C9DC5):
    for c in s.encode():
        h = ((h ^ c) * 0x01000193) & 0xFFFFFFFF
    return h


def key(b):
    return f"{b.board_fen()} {'w' if b.turn else 'b'} {b.castling_xfen()}"


def main(path, user, out):
    user = user.lower()
    seen = set()
    games_at = collections.Counter()
    moves = collections.defaultdict(collections.Counter)
    with open(path) as f:
        while (g := chess.pgn.read_game(f)) is not None:
            h = g.headers
            if h.get("Variant", "Standard") not in ("Standard", "") or "SetUp" in h:
                continue
            white = h["White"].lower() == user
            if not white and h["Black"].lower() != user:
                continue
            b = g.board()
            mine = set()
            for ply, mv in enumerate(g.mainline_moves()):
                k = key(b)
                if ply <= MAX_PLY:
                    seen.add(k)
                if b.turn == white:
                    if k not in mine:
                        games_at[k] += 1
                        mine.add(k)
                    moves[k][(mv.from_square | mv.to_square << 6 | PROMO[mv.promotion] << 12)] += 1
                b.push(mv)
            if b.ply() <= MAX_PLY:
                seen.add(key(b))

    n = len(seen)
    m = int(math.ceil(-n * math.log(FP_RATE) / math.log(2) ** 2 / 8)) * 8
    k = max(1, round(m / n * math.log(2)))
    bits = bytearray(m // 8)
    for s in seen:
        h1, h2 = fnv1a(s), fnv1a(s, 0x050C5D1F) | 1
        for i in range(k):
            j = (h1 + i * h2) % 2**32 % m
            bits[j >> 3] |= 1 << (j & 7)

    table = {}
    for s, c in moves.items():
        if games_at[s] >= MIN_GAMES:
            hs = fnv1a(s)
            assert hs not in table, "hash collision"
            table[hs] = sorted(c.items(), key=lambda kv: -kv[1])
    body = bytearray(b"NKB1" + struct.pack("<IBBI", m, k, MAX_PLY, len(table)))
    body += bits
    for hs in sorted(table):
        mv = table[hs]
        body += struct.pack("<IB", hs, len(mv))
        for code, times in mv:
            body += struct.pack("<HH", code, min(times, 65535))
    open(out, "wb").write(body)
    print(f"positions {n}, bloom {m // 8} bytes, k {k}, table {len(table)}, total {len(body)} bytes")


if __name__ == "__main__":
    main(*sys.argv[1:4])
