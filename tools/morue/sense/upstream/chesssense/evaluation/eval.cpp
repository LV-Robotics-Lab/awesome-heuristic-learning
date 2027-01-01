// Evaluation: fixed piece values plus tables learned from self-play, all added up and blended between an opening and an ending score.
// The square and two-piece tables depend only on where the pieces stand and are updated incrementally; the other features are computed every time.
#include <cstdio>
#include <cstring>
#include <memory>

#include "model.h"

#ifndef LAZY
#define LAZY 1200
#endif
#ifndef SCALE
#define SCALE 200  // percent
#endif
namespace {
int16_t W[PIECES][PIECES][2];  // White's view. W[a][b] is the score of a pair, W[a][a] that of a square
int16_t F[FEATURES][2];
u64 KEY[PIECES];
// The position evaluated last. Sibling positions differ in a few pieces, so only the changes are computed; the result equals a full computation.
struct Cache {
  u64 bb[2][6] = {};
  alignas(32) int32_t list[40] = {};  // unused places hold 0: a white pawn on a1 does not exist, so its score is always 0
  int16_t where[PIECES];
  int n = 0, mg = 0, eg = 0;
  u64 key = 0;  // material signature, light and dark bishops counted separately

  template <int S>
  void sum(int a) {
    const auto& row = W[a];
    __m256i m = _mm256_setzero_si256(), e = m;
    const __m256i lo = _mm256_set1_epi32(1);
    for (int i = 0; i < n; i += 8) {
      const __m256i v = _mm256_i32gather_epi32(reinterpret_cast<const int*>(row), _mm256_load_si256(reinterpret_cast<const __m256i*>(list + i)), 4);
      m = _mm256_add_epi32(m, _mm256_madd_epi16(v, lo));
      e = _mm256_add_epi32(e, _mm256_srai_epi32(v, 16));
    }
    m = _mm256_hadd_epi32(m, e);
    m = _mm256_hadd_epi32(m, m);
    const __m128i r = _mm_add_epi32(_mm256_castsi256_si128(m), _mm256_extracti128_si256(m, 1));
    mg += S * (row[a][0] + _mm_cvtsi128_si32(r)), eg += S * (row[a][1] + _mm_extract_epi32(r, 1));
  }
  void remove(int a) {
    const int i = where[a];
    list[i] = list[--n];
    where[list[i]] = i;
    list[n] = 0;
    sum<-1>(a);
    key -= KEY[a];
  }
  void add(int a) {
    sum<1>(a);
    key += KEY[a];
    where[a] = n;
    list[n++] = a;
  }
  void update(const CSPosition& p) {
    int changed = 0;
    for (int c = 0; c < 2; ++c)
      for (int t = 0; t < 6; ++t) changed += popc(bb[c][t] ^ p.bb[c][t]);
    if (changed > 20) {
      std::memset(bb, 0, sizeof(bb));
      std::memset(list, 0, sizeof(list));
      n = mg = eg = 0;
      key = 0;
    }
    for (int c = 0; c < 2; ++c)
      for (int t = 0; t < 6; ++t)
        for (u64 b = bb[c][t] & ~p.bb[c][t]; b; b &= b - 1) remove(c * 384 + t * 64 + lsb(b));
    for (int c = 0; c < 2; ++c)
      for (int t = 0; t < 6; ++t)
        for (u64 b = p.bb[c][t] & ~bb[c][t]; b; b &= b - 1) add(c * 384 + t * 64 + lsb(b));
    std::memcpy(bb, p.bb, sizeof(bb));
  }
};
thread_local Cache cache;

struct PawnEntry {
  u64 pawns[2] = {~0ull, 0};
  int kings = -1, mg = 0, eg = 0;
  PawnInfo info;
};
thread_local std::unique_ptr<PawnEntry[]> pawn_cache;
constexpr int PAWN_CACHE = 1 << 13;

const PawnEntry& pawn_entry(const CSPosition& p) {
  if (!pawn_cache) pawn_cache.reset(new PawnEntry[PAWN_CACHE]);
  const u64 w = p.bb[0][0], b = p.bb[1][0];
  const int kings = (lsb(p.bb[0][5]) * 64 + lsb(p.bb[1][5])) * 16 + p.castling;
  PawnEntry& e = pawn_cache[_mm_crc32_u64(_mm_crc32_u64(kings, w), b) & (PAWN_CACHE - 1)];
  if (e.pawns[0] != w || e.pawns[1] != b || e.kings != kings) {
    e.pawns[0] = w, e.pawns[1] = b, e.kings = kings, e.mg = e.eg = 0;
    pawn_part(p, e.info, [&](int i, int s) { e.mg += s * F[i][0], e.eg += s * F[i][1]; });
  }
  return e;
}

struct MaterialEntry {
  u64 key = ~0ull;
  int mg, eg, base, phase;
};
thread_local MaterialEntry material_cache[1 << 11];

const MaterialEntry& material_entry(const CSPosition& p) {
  MaterialEntry& e = material_cache[cache.key * 0x9e3779b97f4a7c15ull >> 53];
  if (e.key != cache.key) {
    e = {cache.key, 0, 0, 0, game_phase(p)};
    for (int t = 0; t < 5; ++t) e.base += MATERIAL[t] * (popc(p.bb[0][t]) - popc(p.bb[1][t]));
    material_part(p, [&](int i, int s) { e.mg += s * F[i][0], e.eg += s * F[i][1]; });
  }
  return e;
}
}  // namespace

bool cs_init(const char* path) {
  for (int a = 0; a < PIECES; ++a) {  // every (colour, type, bishop colour) has enough bits never to overflow into the next; kings are not counted
    const int c = a / 384, t = a % 384 / 64, s = a % 64, light = t == 2 && ((s ^ s >> 3) & 1);
    KEY[a] = t == 5 ? 0 : 1ull << (c * 30 + (light ? 25 : t * 5));
  }
  if (!path) return true;  // no table: piece values only
  FILE* f = std::fopen(path, "rb");
  if (!f) return false;
  int head[2] = {};
  std::vector<int16_t> d(DENSE * 2);
  bool ok = std::fread(head, 4, 2, f) == 2 && head[0] == MAGIC && !head[1] && std::fread(d.data(), 2, d.size(), f) == d.size();
  std::fclose(f);
  if (!ok) return false;
  const auto pairs = make_pairs();
  for (int k = 0; k < 2; ++k) {
    for (int a = 0; a < PST_PARAMS; ++a) {
      W[a][a][k] = d[a * 2 + k];
      W[flip_piece(a)][flip_piece(a)][k] = -d[a * 2 + k];
    }
    for (int i = 0; i < PAIR_PARAMS; ++i) {
      const PairRef& r = pairs[i];
      const int v = d[(PST_PARAMS + i) * 2 + k];
      W[r.a][r.b][k] = W[r.b][r.a][k] = v;
      W[r.fa][r.fb][k] = W[r.fb][r.fa][k] = -v;
    }
    for (int i = 0; i < FEATURES; ++i) F[i][k] = d[(FEAT0 + i) * 2 + k];
  }
  return true;
}

// Pruning margins in the search are fixed scores; scaling the evaluation makes them relatively tighter. The factor was chosen by self-play matches.
static int output(int v) {
  v = v * SCALE / 100;
  return v > 9000 ? 9000 : v < -9000 ? -9000 : v;
}

int cs_evaluate(const CSPosition& p) {
  cache.update(p);
  const MaterialEntry& me = material_entry(p);
  const PawnEntry& pe = pawn_entry(p);
  int mg = cache.mg + me.mg + pe.mg, eg = cache.eg + me.eg + pe.eg;
  const int fast = me.base + (mg * me.phase + eg * (24 - me.phase)) / (24 * UNIT);
  if (fast > LAZY || fast < -LAZY) return output(p.stm ? -fast : fast);  // clearly decided, skip the details
  piece_part(p, pe.info, [&](int i, int s) { mg += s * F[i][0], eg += s * F[i][1]; });
  const int v = me.base + (mg * me.phase + eg * (24 - me.phase)) / (24 * UNIT);
  return output(p.stm ? -v : v);
}
