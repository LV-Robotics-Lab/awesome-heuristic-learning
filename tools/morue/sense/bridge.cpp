// SPDX-License-Identifier: GPL-3.0-only
// 2027-01-01. Single-worker WASI adapter for ChessSense's Stockfish 12 research engine.
#include <cstdint>
#include <iostream>
#include <sstream>
#include <string>
#include "bitboard.h"
#include "evaluate.h"
#include "position.h"
#include "search.h"
#include "thread.h"
#include "tt.h"
#include "uci.h"
#include "api.h"
#include "trace.h"
#include "syzygy/tbprobe.h"

namespace Tablebases {
// An empty SyzygyPath matches the author's UCI harness. No tablebase files are bundled.
int MaxCardinality = 0;
void init(const std::string&) {}
WDLScore probe_wdl(Position&, ProbeState* result) { *result = FAIL; return WDLDraw; }
bool root_probe(Position&, Search::RootMoves&) { return false; }
bool root_probe_wdl(Position&, Search::RootMoves&) { return false; }
}

namespace sense {
using std::string;
using std::to_string;
bool enabled, recording;
static int evals, line, firstNode, firstEval, selectedNodes, selectedRaw, lastDepth, lastRaw;
static const Search::Stack* stack;
static string root, sample, events, pending, winner, response, trials, interrupted;
static int nodes() { return int(Threads.nodes_searched()); }
static string uci(int move) { return UCI::move(Move(move), false); }
static string pair(int a, int b) { return "[" + to_string(a) + "," + to_string(b) + "]"; }
static string quote(const string& s) { return "\"" + s + "\""; }
static string nullOr(const string& s) { return s.empty() ? "null" : s; }

void start(int d, int depth, int order, int move, int alpha, int beta) {
    firstNode = nodes();
    firstEval = evals;
    sample.clear(); trials.clear();
    pending = "[" + to_string(d) + "," + to_string(depth) + "," + to_string(order)
            + "," + quote(uci(move)) + "," + to_string(alpha) + "," + to_string(beta);
}
void stage(int sourceLine, int depth, int value) {
    if (!trials.empty()) trials += ",";
    trials += "[" + to_string(sourceLine) + "," + to_string(depth)
            + "," + (Threads.stop ? string("null") : to_string(value))
            + "," + to_string(nodes()) + "," + to_string(evals) + "]";
}
static string end() {
    return "," + to_string(nodes()-firstNode) + "," + to_string(nodes())
         + "," + to_string(evals-firstEval) + "," + nullOr(sample) + ",[" + trials + "]]";
}
void finish(int value, bool accepted) {
    if (!events.empty()) events += ",";
    events += pending + "," + to_string(value) + (accepted ? ",1" : ",0") + end();
    pending.clear();
}
void at(const Search::Stack* ss, int sourceLine) {
    if (!enabled) return;
    ++evals;
    recording = pending.empty() ? (!ss->ply && root.empty()) : sample.empty();
    if (recording) stack = ss, line = sourceLine;
}
struct Values {
    int base, phase, sm, se, mm, me, pm, pe, fast, m, e, v;
    bool lazy;
};
static Values parts;
void components(int base, int phase, int sm, int se, int mm, int me, int pm, int pe, int fast) {
    parts = {base, phase, sm, se, mm, me, pm, pe, fast, sm+mm+pm, se+me+pe, fast, true};
}
void detail(int mg, int eg, int v) {
    parts.m = mg; parts.e = eg; parts.v = v; parts.lazy = false;
}
void leaf(const Position& p, int raw, int scaled) {
    auto& v = parts;
    string path;
    for (int k = stack->ply; k > 0; --k) {
        if (!path.empty()) path += ",";
        path += quote(uci((stack-k)->currentMove));
    }
    string& out = pending.empty() ? root : sample;
    out = "[" + quote(p.fen()) + "," + to_string(line) + ",[" + path + "]," + to_string(nodes())
        + "," + to_string(evals) + "," + to_string(raw) + "," + to_string(scaled)
        + "," + to_string(v.base) + "," + to_string(v.phase)
        + "," + pair(v.sm,v.se) + "," + pair(v.mm,v.me) + "," + pair(v.pm,v.pe)
        + "," + to_string(v.fast) + "," + to_string(v.m) + "," + to_string(v.e)
        + "," + to_string(v.v) + (v.lazy ? ",1]" : ",0]");
    recording = false;
}
void report(int depth, int raw) { lastDepth = depth; lastRaw = raw; }
void selected(int move, int raw) {
    if (!pending.empty()) interrupted = pending + ",null,0" + end();
    winner = uci(move); selectedNodes = nodes(); selectedRaw = raw;
}
static void reset(bool trace) {
    events.clear(); pending.clear(); interrupted.clear(); root.clear(); sample.clear(); winner.clear();
    evals = selectedNodes = selectedRaw = lastDepth = lastRaw = 0;
    enabled = trace;
    recording = false;
}
static char fen[128];
alignas(16) static uint8_t table[668152];
static int complete() {
    response = "[" + quote(winner) + "," + to_string(lastDepth) + "," + to_string(lastRaw)
        + "," + to_string(Threads.main()->completedDepth) + "," + to_string(selectedRaw)
        + "," + to_string(selectedNodes) + "," + to_string(evals) + "," + nullOr(root) + ",["
        + events + "]," + nullOr(interrupted) + "]";
    return response.size();
}
}

#define EXPORT(NAME) extern "C" __attribute__((export_name(#NAME)))
EXPORT(board) char* board() { return sense::fen; }
EXPORT(weights) uint8_t* weights() { return sense::table; }
EXPORT(result) const char* result() { return sense::response.data(); }
EXPORT(setup) int setup() {
    if (!cs_init(reinterpret_cast<char*>(sense::table))) return 0;
    UCI::init(Options);
    Tune::init();
    Bitboards::init();
    Position::init();
    Threads.set(1);
    Search::clear();
    return int(Options["Hash"]) == 16 && !Eval::useNNUE;
}
EXPORT(play) int play(int limit, int trace) {
    if (limit != 20000 && (limit < 1 || limit > 4)) return 0;
    sense::reset(trace);
    Search::clear();
    Position pos;
    StateListPtr states(new std::deque<StateInfo>(1));
    pos.set(sense::fen, false, &states->back(), Threads.main());
    Search::LimitsType limits;
    limits.startTime = now();
    if (limit == 20000) limits.nodes = limit;
    else limits.depth = limit;
    Threads.start_thinking(pos, states, limits, false);
    return sense::complete();
}
