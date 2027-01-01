// Numbering of the two-piece table. Piece index = colour * 384 + piece type * 64 + square.
// Swapping colours and flipping the board must negate the score, so both forms of a pair share one parameter.
#pragma once
#include <algorithm>
#include <cstdint>
#include <vector>

constexpr int PIECES = 768;
constexpr int PST_PARAMS = 384;      // per phase
constexpr int PAIR_PARAMS = 135056;  // per phase

inline int flip_piece(int a) { return (a >= 384 ? a - 384 : a + 384) ^ 56; }

inline bool valid_piece(int a) {  // pawns are never on the first or last rank
  int s = a % 64, t = a % 384 / 64;
  return t != 0 || (s >= 8 && s < 56);
}

struct PairRef {
  int a, b;    // canonical form, a < b, score +w
  int fa, fb;  // flipped form, fa < fb, score -w
};

inline std::vector<PairRef> make_pairs() {
  std::vector<PairRef> v;
  v.reserve(PAIR_PARAMS);
  for (int a = 0; a < PIECES; ++a)
    for (int b = a + 1; b < PIECES; ++b) {
      if (!valid_piece(a) || !valid_piece(b)) continue;
      int x = flip_piece(a), y = flip_piece(b);
      if (x > y) std::swap(x, y);
      if (a * PIECES + b < x * PIECES + y) v.push_back({a, b, x, y});  // a pair that flips onto itself must score 0
    }
  return v;
}
