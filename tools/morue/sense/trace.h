// SPDX-License-Identifier: GPL-3.0-only
// 2027-01-01. Read-only observers at SF12's root and ChessSense's actual static evaluations.
#pragma once
class Position;
namespace Search { struct Stack; }
namespace sense {
extern bool enabled, recording;
void start(int depth, int plyDepth, int order, int move, int alpha, int beta);
void stage(int line, int depth, int value);
void finish(int value, bool accepted);
void at(const Search::Stack*, int sourceLine);
void components(int base, int phase, int sqM, int sqE, int matM, int matE, int pawnM, int pawnE, int fast);
void detail(int mg, int eg, int v);
void leaf(const Position&, int raw, int scaled);
void report(int depth, int raw);
void selected(int move, int raw);
}
