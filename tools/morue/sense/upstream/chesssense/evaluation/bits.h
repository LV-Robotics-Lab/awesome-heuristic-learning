// Bit operations and attack tables.
#pragma once
#include <immintrin.h>

#include <cstdint>

using u64 = uint64_t;
constexpr u64 FILE_A = 0x0101010101010101ull, RANK_1 = 0xffull;
inline int lsb(u64 b) { return __builtin_ctzll(b); }
inline int msb(u64 b) { return 63 - __builtin_clzll(b); }
inline int popc(u64 b) { return __builtin_popcountll(b); }
inline int imin(int a, int b) { return a < b ? a : b; }

struct AttackTables {
  u64 knight[64], king[64], rookMask[64], bishopMask[64];
  u64 *rook[64], *bishop[64];
  u64 line[64][64];  // squares strictly between two squares on one line
  uint8_t dist[64][64];
  u64 store[102400 + 5248];

  static u64 slide(int s, u64 occ, const int (*d)[2], bool mask) {
    u64 r = 0;
    for (int i = 0; i < 4; ++i)
      for (int f = s % 8 + d[i][0], k = s / 8 + d[i][1]; f >= 0 && f < 8 && k >= 0 && k < 8; f += d[i][0], k += d[i][1]) {
        if (mask) {
          const int nf = f + d[i][0], nk = k + d[i][1];
          if (nf < 0 || nf > 7 || nk < 0 || nk > 7) break;
        }
        r |= 1ull << (k * 8 + f);
        if (occ >> (k * 8 + f) & 1) break;
      }
    return r;
  }
  AttackTables() {
    static constexpr int R[4][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}}, B[4][2] = {{1, 1}, {1, -1}, {-1, 1}, {-1, -1}};
    u64* next = store;
    for (int s = 0; s < 64; ++s) {
      knight[s] = king[s] = 0;
      for (int t = 0; t < 64; ++t) {
        const int df = s % 8 > t % 8 ? s % 8 - t % 8 : t % 8 - s % 8, dr = s / 8 > t / 8 ? s / 8 - t / 8 : t / 8 - s / 8;
        dist[s][t] = df > dr ? df : dr;
        if (df * dr == 2) knight[s] |= 1ull << t;
        if (dist[s][t] == 1) king[s] |= 1ull << t;
        line[s][t] = 0;
      }
      rookMask[s] = slide(s, 0, R, true);
      bishopMask[s] = slide(s, 0, B, true);
      rook[s] = next;
      for (int i = 0; i < 1 << popc(rookMask[s]); ++i) *next++ = slide(s, _pdep_u64(i, rookMask[s]), R, false);
      bishop[s] = next;
      for (int i = 0; i < 1 << popc(bishopMask[s]); ++i) *next++ = slide(s, _pdep_u64(i, bishopMask[s]), B, false);
    }
    for (int s = 0; s < 64; ++s)
      for (int t = 0; t < 64; ++t) {
        const u64 a = 1ull << s, b = 1ull << t;
        if (rookAt(s, 0) & b) line[s][t] = rookAt(s, b) & rookAt(t, a);
        if (bishopAt(s, 0) & b) line[s][t] = bishopAt(s, b) & bishopAt(t, a);
      }
  }
  u64 rookAt(int s, u64 occ) const { return rook[s][_pext_u64(occ, rookMask[s])]; }
  u64 bishopAt(int s, u64 occ) const { return bishop[s][_pext_u64(occ, bishopMask[s])]; }
};
inline const AttackTables AT;

// Moves relative to the colour: C = 0 means up is north
template <int C>
inline u64 up(u64 b) { return C ? b >> 8 : b << 8; }
template <int C>
inline u64 down(u64 b) { return C ? b << 8 : b >> 8; }
inline u64 west(u64 b) { return b >> 1 & ~(FILE_A << 7); }
inline u64 east(u64 b) { return b << 1 & ~FILE_A; }
template <int C>
inline u64 pawnAttacks(u64 b) { return west(up<C>(b)) | east(up<C>(b)); }
template <int C>
inline u64 fillUp(u64 b) {
  if (C) return b |= b >> 8, b |= b >> 16, b | b >> 32;
  return b |= b << 8, b |= b << 16, b | b << 32;
}
inline u64 fileFill(u64 b) { return fillUp<0>(b) | fillUp<1>(b); }
