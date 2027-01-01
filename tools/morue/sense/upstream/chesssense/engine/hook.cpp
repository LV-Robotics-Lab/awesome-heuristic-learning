// Replaces evaluate.cpp, psqt.cpp and main.cpp of Stockfish 12: same search, evaluation comes from cs_evaluate.
#include <algorithm>
#include <cstdlib>
#include <iostream>
#include <string>

#include "bitboard.h"
#include "evaluate.h"
#include "position.h"
#include "search.h"
#include "thread.h"
#include "tt.h"
#include "uci.h"
#include "api.h"

namespace PSQT { Score psq[PIECE_NB][SQUARE_NB]; }  // all zero, not used by the search

static int raw_eval(const Position& pos) {
  CSPosition p;
  for (Color c : {WHITE, BLACK})
    for (int t = PAWN; t <= KING; ++t)
      p.bb[c][t - PAWN] = pos.pieces(c, PieceType(t));
  p.stm = pos.side_to_move();
  p.castling = (pos.can_castle(WHITE_OO) ? 1 : 0) | (pos.can_castle(WHITE_OOO) ? 2 : 0)
             | (pos.can_castle(BLACK_OO) ? 4 : 0) | (pos.can_castle(BLACK_OOO) ? 8 : 0);
  p.ep = pos.ep_square() == SQ_NONE ? -1 : int(pos.ep_square());
  p.rule50 = pos.rule50_count();
  return cs_evaluate(p);
}

namespace Eval {
bool useNNUE = false;
std::string eval_file_loaded = "None";
void init_NNUE() {}
void verify_NNUE() {}

Value evaluate(const Position& pos) {
  Value v = Value(raw_eval(pos)) + Tempo;
  v = v * (100 - pos.rule50_count()) / 100;
  return std::clamp(v, VALUE_TB_LOSS_IN_MAX_PLY + 1, VALUE_TB_WIN_IN_MAX_PLY - 1);
}

std::string trace(const Position& pos) {
  return pos.checkers() ? "raw none" : "raw " + std::to_string(raw_eval(pos));
}
}  // namespace Eval

int main(int argc, char* argv[]) {
  if (!cs_init(std::getenv("CS_TABLE"))) {
    std::cerr << "cs_init failed" << std::endl;
    return 1;
  }
  CommandLine::init(argc, argv);
  UCI::init(Options);
  Tune::init();
  Bitboards::init();
  Position::init();
  Threads.set(size_t(Options["Threads"]));
  Search::clear();
  UCI::loop(argc, argv);
  Threads.set(0);
  return 0;
}
