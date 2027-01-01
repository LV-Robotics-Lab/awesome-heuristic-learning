// Layout of the parameters and of the self-play records. Weights are in 1/16 point, two per cell: opening, ending.
// Table file: int32 magic, int32 0, int16[DENSE][2].
#pragma once
#include <vector>

#include "terms.h"
#include "pairs.h"

constexpr int MATERIAL[6] = {200, 600, 600, 1000, 1800, 0};
constexpr int UNIT = 16;
constexpr int MAGIC = 0x32305343;
constexpr int TEMPO = 28;  // bonus for the side to move, added outside cs_evaluate

constexpr int FEAT0 = PST_PARAMS + PAIR_PARAMS;
constexpr int DENSE = FEAT0 + FEATURES;

#pragma pack(push, 1)
struct Pos {
  u64 side[2];
  uint8_t pc[16];
  uint32_t game;
  int16_t y;
  uint8_t info, rest;

  int result2() const { return info & 3; }
  int stm() const { return info >> 2 & 1; }
  bool noisy() const { return info >> 3 & 1; }
  bool branch() const { return info >> 4 & 1; }
  // Fills the position and the list of piece indices; returns the number of pieces
  int unpack(CSPosition& p, int16_t* list) const {
    p = {};
    int n = 0;
    for (u64 b = side[0] | side[1]; b; b &= b - 1, ++n) {
      const int s = lsb(b), v = pc[n / 2] >> (n % 2 * 4) & 15, c = v / 6, t = v % 6;
      p.bb[c][t] |= 1ull << s;
      list[n] = c * 384 + t * 64 + s;
    }
    p.stm = stm();
    p.castling = rest & 15;
    p.ep = rest >> 4 ? (p.stm ? 16 : 40) + (rest >> 4) - 1 : -1;
    return n;
  }
};
#pragma pack(pop)
static_assert(sizeof(Pos) == 40);
