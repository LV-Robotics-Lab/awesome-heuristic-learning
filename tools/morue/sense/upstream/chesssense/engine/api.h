// Fixed interface of the evaluation function. An evaluation needs only this header and build/libsearch.a.
#pragma once
#include <cstdint>

struct CSPosition {
  // bb[color][piece]: color 0 white, 1 black; piece 0 pawn, 1 knight, 2 bishop, 3 rook, 4 queen, 5 king; bit 0 is a1, bit 63 is h8
  uint64_t bb[2][6];
  int stm;       // side to move: 0 white, 1 black
  int castling;  // 1 white short, 2 white long, 4 black short, 8 black long
  int ep;        // en passant square, or -1
  int rule50;    // plies since the last capture or pawn move
};

// Called once at start. table is the path of the table file, or nullptr. Returning false ends the program.
bool cs_init(const char* table);

// Score for the side to move, without the tempo bonus; about 208 = one pawn in the endgame.
// Never called in check. The caller adds the tempo bonus (28) and scales by rule50.
int cs_evaluate(const CSPosition& pos);
