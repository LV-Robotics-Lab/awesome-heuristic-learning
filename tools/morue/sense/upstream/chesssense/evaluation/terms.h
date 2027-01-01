// Features that depend on occupancy and attacks. Evaluation and fit share this file, so both use the same definition.
// Each feature is the index of a table cell chosen by hand-written conditions; the score is the sum of the cells (opening and ending, blended by phase).
// Each side is seen from its own view (Black flipped): White counts positive, Black negative.
#pragma once
#include "api.h"
#include "bits.h"

struct Block {
  const char* name;
  int offset, size;
};

enum {
  // pawns, kings and castling rights only (cached by pawn structure)
  PAWN = 0,                     // [square 64][passed 2][opposed 2][supporters 3][phalanx 2][normal/backward/isolated 3]
  SHELTER = PAWN + 64 * 72,     // [king file 8][left, middle, right 3][king on back rank/other 2][nearest own pawn rank 8][nearest enemy pawn rank 8]
  CASTLE = SHELTER + 48 * 64,   // [own castling rights 4]
  // piece counts only (cached by material signature)
  MATPAWN = CASTLE + 4,         // [piece balance -5..5][own pawns 9][enemy pawns 9]
  ENDCLASS = MATPAWN + 891,     // [ending type 8][own pawns 9][enemy pawns 9]
  MATSIG = ENDCLASS + 648,      // 0-2 knights, bishops, rooks and queens of each side, 3^8, seen from the own side
  MATCOUNT = MATSIG + 6561,     // [pieces on the board 33][balance with pawns -12..12]
  // occupancy and attacks (computed every time)
  MOB = MATCOUNT + 825,         // [knight, bishop, rook, queen][squares it can go to]
  OUTPOST = MOB + 4 * 28,       // [knight/bishop][square 64][supported by a pawn 2][can be chased by a pawn 2]
  ROOK = OUTPOST + 512,         // [rook/queen][square 64][file: no pawns/no own/no enemy/both 4]
  STATE = ROOK + 512,           // pieces except kings [type 5][square 64][attacked: no/by pawn/once/more 4][defended: no/yes/by pawn 3][own move 2]; skipped if defended and not attacked
  HITTER = STATE + 7680,        // own attacked piece [type 5][set of attacking types 64][defended: no/yes/by pawn 3][own move 2]
  HANG = HITTER + 1920,         // [own pieces under threat 0-3][own move]
  PUSH = HANG + 8,              // own piece that an enemy pawn can attack by advancing [type 5][own move 2]
  XRAY = PUSH + 10,             // own slider aims through one piece at the enemy king/queen [slider 3][queen 2][piece between 6][it is our own 2][own move 2]
  PASSED = XRAY + 144,          // [rank 8][state of the square ahead 5][own king distance 6][enemy king distance 6]
  PATH = PASSED + 8 * 180,      // passed pawn [rank 8][piece on the path 2][path attacked 2][rook behind: none/own/enemy 3][enemy has only pawns and cannot catch it 2]
  KDANGER = PATH + 8 * 24,      // attack on the enemy king [attackers 5][weak squares 6][safe checks 4][own queen 2][own move 2]
  DANGER2 = KDANGER + 480,      // attack on the enemy king [weighted attackers 12][attacked squares / 2 8][undefended squares near the king 5][own queen 2][own move 2]
  CHECKS = DANGER2 + 1920,      // attack on the enemy king [set of types with a safe check 16][own move 2]
  SPACE = CHECKS + 32,          // [central squares we control and enemy pawns do not 0-24]
  FEATURES = SPACE + 25
};

constexpr Block BLOCKS[] = {
    {"pawn", PAWN, SHELTER - PAWN},      {"shelter", SHELTER, CASTLE - SHELTER}, {"castle", CASTLE, MATPAWN - CASTLE},
    {"matpawn", MATPAWN, ENDCLASS - MATPAWN}, {"endclass", ENDCLASS, MATSIG - ENDCLASS},
    {"matsig", MATSIG, MATCOUNT - MATSIG}, {"matcount", MATCOUNT, MOB - MATCOUNT}, {"mob", MOB, OUTPOST - MOB},
    {"outpost", OUTPOST, ROOK - OUTPOST}, {"rook", ROOK, STATE - ROOK},         {"state", STATE, HITTER - STATE},
    {"hitter", HITTER, HANG - HITTER},   {"hang", HANG, PUSH - HANG},          {"push", PUSH, XRAY - PUSH},
    {"xray", XRAY, PASSED - XRAY},       {"passed", PASSED, PATH - PASSED},    {"path", PATH, KDANGER - PATH},
    {"kdanger", KDANGER, DANGER2 - KDANGER}, {"danger2", DANGER2, CHECKS - DANGER2}, {"checks", CHECKS, SPACE - CHECKS},
    {"space", SPACE, FEATURES - SPACE},
};

constexpr int PHASE[6] = {0, 1, 1, 2, 4, 0};  // 24 at the start
inline int game_phase(const CSPosition& p) {
  int n = 0;
  for (int t = 1; t < 5; ++t) n += PHASE[t] * popc(p.bb[0][t] | p.bb[1][t]);
  return n > 24 ? 24 : n;
}

struct Attacks {
  u64 occ, side[2], by[2][6], all[2], twice[2];
  u64 from[64];  // squares attacked by each piece that is not a pawn
  uint8_t type[64];
  explicit Attacks(const CSPosition& p) {
    for (int c = 0; c < 2; ++c) side[c] = p.bb[c][0] | p.bb[c][1] | p.bb[c][2] | p.bb[c][3] | p.bb[c][4] | p.bb[c][5];
    occ = side[0] | side[1];
    for (int c = 0; c < 2; ++c) {
      const u64 pw = p.bb[c][0], l = c ? west(pw) >> 8 : west(pw) << 8, r = c ? east(pw) >> 8 : east(pw) << 8;
      by[c][0] = all[c] = l | r;
      twice[c] = l & r;
      for (u64 b = pw; b; b &= b - 1) type[lsb(b)] = 0;
      for (int t = 1; t < 6; ++t) {
        by[c][t] = 0;
        for (u64 b = p.bb[c][t]; b; b &= b - 1) {
          const int s = lsb(b);
          u64 a = 0;
          if (t == 1) a = AT.knight[s];
          if (t == 2 || t == 4) a |= AT.bishopAt(s, occ);
          if (t == 3 || t == 4) a |= AT.rookAt(s, occ);
          if (t == 5) a = AT.king[s];
          type[s] = t;
          from[s] = a;
          twice[c] |= all[c] & a;
          all[c] |= a;
          by[c][t] |= a;
        }
      }
    }
  }
};

inline int end_class(const CSPosition& p) {
  const u64 q = p.bb[0][4] | p.bb[1][4], r = p.bb[0][3] | p.bb[1][3], n = p.bb[0][1] | p.bb[1][1];
  const u64 wb = p.bb[0][2], bb = p.bb[1][2], light = 0x55aa55aa55aa55aaull;
  const bool ocb = popc(wb) == 1 && popc(bb) == 1 && !(wb & light) != !(bb & light);
  if (!(q | r | n | wb | bb)) return 0;                    // pawn ending
  if (ocb && !(q | r | n)) return 1;                       // opposite-coloured bishops
  if (ocb && !(q | n)) return 2;                           // opposite-coloured bishops with rooks
  if (ocb) return 3;                                       // other opposite-coloured bishops
  if (!(q | n | wb | bb)) return 4;                        // rook ending
  if (!(q | r)) return 5;                                  // minor piece ending
  if (!(r | n | wb | bb)) return 6;                        // queen ending
  return 7;
}

// What depends only on pawns and kings; cached by pawn structure during play
struct PawnInfo {
  u64 passed[2], files[2], span[2];  // passed pawns; files with pawns; squares the pawns can ever attack
};

template <int C, class E>
inline void pawn_features(const u64 (&bb)[2][6], int castling, PawnInfo& P, E&& emit) {
  constexpr int D = 1 - C, F = C ? 56 : 0;
  const u64 own = bb[C][0], opp = bb[D][0];
  const u64 files = P.files[C] = fileFill(own), adj_own = west(files) | east(files);
  const u64 my_front = fillUp<C>(up<C>(own));
  P.span[C] = west(my_front) | east(my_front);
  const u64 opp_front = fillUp<D>(down<C>(opp)), opp_block = opp_front | west(opp_front) | east(opp_front);
  const u64 own_reach = fillUp<C>(own), own_support = west(own_reach) | east(own_reach);  // an own pawn on a neighbouring file at the same rank or further back
  const u64 phal = west(own) | east(own), their_att = pawnAttacks<D>(opp);
  P.passed[C] = 0;
  for (u64 b = own; b; b &= b - 1) {
    const int s = lsb(b), r = s ^ F;
    const u64 bit = b & -b, stop = up<C>(bit), front = fillUp<C>(stop);
    const bool passed = !(opp_block & bit) && !(front & own);
    const bool opposed = front & opp;
    const int sup = popc(pawnAttacks<D>(bit) & own);
    const int state = !(adj_own & bit) ? 2 : !(own_support & bit) && (stop & (their_att | opp)) ? 1 : 0;
    emit(PAWN + r * 72 + (((passed * 2 + opposed) * 3 + sup) * 2 + !!(phal & bit)) * 3 + state);
    if (passed) P.passed[C] |= bit;
  }
  const int ksq = lsb(bb[C][5]);
  // King shelter
  const int kf = ksq & 7, kr = (ksq ^ F) >> 3, center = kf < 1 ? 1 : kf > 6 ? 6 : kf;
  const u64 ahead = fillUp<C>(RANK_1 << (ksq & 56));
  for (int i = 0; i < 3; ++i) {
    const u64 file = FILE_A << (center - 1 + i);
    const u64 o = own & file & ahead, e = opp & file & ahead;
    const int ro = !o ? 0 : (C ? msb(o) ^ 56 : lsb(o)) >> 3, re = !e ? 0 : (C ? msb(e) ^ 56 : lsb(e)) >> 3;
    emit(SHELTER + ((kf * 3 + i) * 2 + (kr > 0)) * 64 + ro * 8 + re);
  }
  emit(CASTLE + (C ? castling >> 2 & 3 : castling & 3));
}

template <int C, class E>
inline void material_features(const int (&n)[2][5], int cls, E&& emit) {
  constexpr int D = 1 - C, V[5] = {0, 3, 3, 5, 9};
  int diff = 0, all = 2, sig = 0;
  for (int t = 0; t < 5; ++t) diff += V[t] * (n[C][t] - n[D][t]), all += n[C][t] + n[D][t];
  for (int c : {C, D})
    for (int t = 1; t < 5; ++t) sig = sig * 3 + imin(n[c][t], 2);
  const int full = diff + n[C][0] - n[D][0], np = imin(n[C][0], 8), nq = imin(n[D][0], 8);
  const auto clamp = [](int v, int m) { return v > m ? m : v < -m ? -m : v; };
  emit(MATPAWN + ((clamp(diff, 5) + 5) * 9 + np) * 9 + nq);
  emit(ENDCLASS + (cls * 9 + np) * 9 + nq);
  emit(MATSIG + sig);
  emit(MATCOUNT + imin(all, 32) * 25 + 12 + clamp(full, 12));
}

template <int C, class E>
inline void piece_features(const CSPosition& p, const Attacks& A, const PawnInfo& P, E&& emit) {
  constexpr int D = 1 - C, F = C ? 56 : 0;
  const u64 own = p.bb[C][0], opp = p.bb[D][0], king = p.bb[C][5];
  const bool my_move = p.stm == C;
  const int ksq = lsb(king), eksq = lsb(p.bb[D][5]);
  const u64 their_pawn_att = A.by[D][0], my_pawn_att = A.by[C][0];

  // Each piece: mobility, outposts or files, pressure on the enemy king
  const u64 mob_area = ~(own | king | their_pawn_att), ek = p.bb[D][5];
  const u64 ring = AT.king[eksq] | up<D>(AT.king[eksq]) | ek, near = ring & ~ek;
  int attackers = 0, units = 0, hits = 0;
  constexpr int U[6] = {0, 2, 2, 3, 5, 0};
  for (int t = 1; t < 5; ++t)
    for (u64 b = p.bb[C][t]; b; b &= b - 1) {
      const int s = lsb(b), r = s ^ F;
      const u64 a = A.from[s];
      emit(MOB + (t - 1) * 28 + popc(a & mob_area));
      const u64 pat = t < 3 ? P.span[D] : P.files[D], pat2 = t < 3 ? my_pawn_att : P.files[C];
      emit(OUTPOST + ((t - 1) * 64 + r) * 4 + (pat2 >> s & 1) * 2 + (pat >> s & 1));  // ROOK follows OUTPOST directly
      const bool h = a & ring;
      attackers += h, units += h * U[t], hits += popc(a & near);
    }

  // Attackers and defenders of every piece except the king
  for (u64 b = A.side[C] & ~king & (A.all[D] | ~A.all[C]); b; b &= b - 1) {
    const int s = lsb(b);
    const int att = A.by[D][0] >> s & 1 ? 1 : (A.all[D] >> s & 1) * 2 + (A.twice[D] >> s & 1);
    const int def = (A.all[C] >> s & 1) + (my_pawn_att >> s & 1);
    emit(STATE + ((A.type[s] * 64 + (s ^ F)) * 4 + att) * 6 + def * 2 + my_move);
    if (att) {
      int set = 0;
      for (int k = 0; k < 6; ++k) set |= (A.by[D][k] >> s & 1) << k;
      emit(HITTER + ((A.type[s] * 64 + set) * 3 + def) * 2 + my_move);
    }
  }
  {  // undefended, or attacked by a cheaper piece
    const u64 minor = A.by[D][1] | A.by[D][2], rq = p.bb[C][3] | p.bb[C][4], pieces = A.side[C] & ~own & ~king;
    const u64 hang = (A.side[C] & ~king & A.all[D] & ~A.all[C]) | (pieces & their_pawn_att) | (rq & minor) | (p.bb[C][4] & A.by[D][3]);
    emit(HANG + imin(popc(hang), 3) * 2 + my_move);
    const u64 push = up<D>(opp) & ~A.occ & (~A.all[C] | A.all[D]) & ~my_pawn_att;
    for (u64 b = pawnAttacks<D>(push) & pieces; b; b &= b - 1) emit(PUSH + A.type[lsb(b)] * 2 + my_move);
  }
  // Sliders aiming through one piece at the enemy king or queen
  for (int g = 0; g < 2; ++g)
    for (u64 b = p.bb[D][5 - g]; b; b &= b - 1) {
      const int s = lsb(b);
      const u64 q = g ? 0 : p.bb[C][4];
      for (u64 x = (AT.rookAt(s, 0) & (p.bb[C][3] | q)) | (AT.bishopAt(s, 0) & (p.bb[C][2] | q)); x; x &= x - 1) {
        const int z = lsb(x);
        const u64 mid = AT.line[s][z] & A.occ;
        if (!mid || (mid & (mid - 1))) continue;
        emit(XRAY + (((A.type[z] - 2) * 2 + g) * 6 + A.type[lsb(mid)]) * 4 + !!(mid & A.side[C]) * 2 + my_move);
      }
    }

  // Passed pawns
  const bool pawns_only = !(A.side[D] & ~opp & ~ek);
  for (u64 b = P.passed[C]; b; b &= b - 1) {
    const int s = lsb(b), r = s ^ F;
    const u64 bit = b & -b, stop = up<C>(bit), front = fillUp<C>(stop);
    const int st = s + (C ? -8 : 8), rank = r >> 3;
    const int block = stop & A.side[D] ? 4 : stop & A.occ ? 3 : !(stop & A.all[D]) ? 0 : stop & A.all[C] ? 1 : 2;
    emit(PASSED + rank * 180 + (block * 6 + imin(AT.dist[ksq][st], 5)) * 6 + imin(AT.dist[eksq][st], 5));
    const u64 behind = AT.rookAt(s, A.occ) & fillUp<D>(down<C>(bit));
    const int rk = behind & p.bb[C][3] ? 1 : behind & p.bb[D][3] ? 2 : 0;
    const int promo = ((r & 7) | 56) ^ F, left = 7 - rank - (rank == 1);
    const bool runs = pawns_only && AT.dist[eksq][promo] - !my_move > left && !(front & A.occ);
    emit(PATH + rank * 24 + ((!!(front & A.occ) * 2 + !!(front & A.all[D])) * 3 + rk) * 2 + runs);
  }

  // Attack on the enemy king
  {
    const u64 only_king = A.by[D][5] & ~A.twice[D];
    const u64 weak = ring & A.all[C] & (~A.all[D] | only_king | (A.twice[C] & ~A.twice[D] & ~their_pawn_att));
    const u64 safe = ~A.side[C] & (~A.all[D] | (only_king & A.twice[C]));
    const u64 rk = AT.rookAt(eksq, A.occ) & safe, bs = AT.bishopAt(eksq, A.occ) & safe;
    const u64 cn = AT.knight[eksq] & A.by[C][1] & safe, cb = bs & A.by[C][2], cr = rk & A.by[C][3], cq = (rk | bs) & A.by[C][4];
    const bool q = p.bb[C][4];
    emit(KDANGER + (((imin(attackers, 4) * 6 + imin(popc(weak), 5)) * 4 + imin(popc(cn) + popc(cb) + popc(cr) + popc(cq), 3)) * 2 + q) * 2 + my_move);
    emit(DANGER2 + (((imin(units, 11) * 8 + imin(hits / 2, 7)) * 5 + imin(popc(near & ~A.all[D]), 4)) * 2 + q) * 2 + my_move);
    emit(CHECKS + (int(!!cn) | int(!!cb) << 1 | int(!!cr) << 2 | int(!!cq) << 3) * 2 + my_move);
  }
  const u64 zone = 0x3c3c3c3c3c3c3c3cull & (C ? 0x00ffffff00000000ull : 0x00000000ffffff00ull);
  emit(SPACE + popc(zone & ~own & ~their_pawn_att & (A.all[C] | fillUp<D>(own))));
}

// The three parts can be cached separately; emit(index, sign)
template <class E>
inline void pawn_part(const CSPosition& p, PawnInfo& P, E&& emit) {
  pawn_features<0>(p.bb, p.castling, P, [&](int i) { emit(i, 1); });
  pawn_features<1>(p.bb, p.castling, P, [&](int i) { emit(i, -1); });
}
template <class E>
inline void material_part(const CSPosition& p, E&& emit) {
  int n[2][5];
  for (int c = 0; c < 2; ++c)
    for (int t = 0; t < 5; ++t) n[c][t] = popc(p.bb[c][t]);
  const int cls = end_class(p);
  material_features<0>(n, cls, [&](int i) { emit(i, 1); });
  material_features<1>(n, cls, [&](int i) { emit(i, -1); });
}
template <class E>
inline void piece_part(const CSPosition& p, const PawnInfo& P, E&& emit) {
  const Attacks A(p);
  piece_features<0>(p, A, P, [&](int i) { emit(i, 1); });
  piece_features<1>(p, A, P, [&](int i) { emit(i, -1); });
}
template <class E>
inline void features(const CSPosition& p, E&& emit) {
  PawnInfo P;
  pawn_part(p, P, emit);
  material_part(p, emit);
  piece_part(p, P, emit);
}
