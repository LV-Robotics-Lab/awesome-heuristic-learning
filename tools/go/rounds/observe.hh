#pragma once

// Probes are inserted only in the WASM build. Never feed these rows to a
// player. Each entry owns a snapshot, including any votes left by a reused
// search tree. Keep visits separate from the count vector returned to GTP.
#include "api.h"
#include <cstdint>
#include <cstdlib>

namespace ah_view {
constexpr int cap = 4096;
struct Note {
    int stage, line, active, sequence;
};
static std::array<float,362> tape[cap];
static Note notes[cap];
static int size, iteration;

inline std::array<float,362>& open(int stage,int line,int active=-1) {
    if (size >= cap) std::abort();
    if (stage==2 || stage==3 || stage==4 || stage==5) ++iteration;
    auto& frame=tape[size];
    frame.fill(0);
    notes[size++]={stage,line,active,iteration};
    return frame;
}
inline void begin() {
    size=iteration=0;
    open(0,0);
}
inline void scores(int stage,int line,const task::Counts& root,int focus=-1) {
    auto& row=open(stage,line,focus);
    for(int i=0;i<362;++i) row[i]=root[go19::point(i)];
}
template<class List> inline void children(int stage, int line, const List& edges) {
    auto& row=open(stage,line);
    for(const auto& x:edges) row[go19::index(x.move)]=stage==1?x.prior:x.count;
}
template<class T> inline void tree(int stage, int line, const T* root) {
    auto& row=open(stage,line);
    for(int j=0;j<root->k;++j) {
        const auto& x=root->e[j];
        row[go19::index(x.p)]=stage==1?x.prior:x.n;
    }
}
// A scope guard records the result even if a loop uses continue or return.
template<class Fn> struct Guard {Fn f; ~Guard(){f();}};
template<class Fn> inline auto after(Fn f){return Guard<Fn>{f};}
}

extern "C" __attribute__((export_name("trace_rows"))) int trace_rows() {return ah_view::size;}
extern "C" __attribute__((export_name("trace_data"))) const float* trace_data() {return ah_view::tape[0].data();}
extern "C" __attribute__((export_name("trace_meta"))) const ah_view::Note* trace_meta() {return ah_view::notes;}
