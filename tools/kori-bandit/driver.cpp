#include <cstdio>
#include <cstdint>
#include <cstring>
#include <cstdlib>
#include <memory>

struct Trace {
    double meta[12];
    double state[6][10];
    double events[160][6];
};
static Trace records[4];
static Trace *active;
static int rescaled = 0;

// All function arguments are values from the call site, with no draws or
// function calls that could alter the policy or the reward generator.
static void record(int line, double a=0, double b=0, double c=0, double d=0, double e=0) {
    if (line == 41) rescaled |= (1 << int(a));
    if (!active) return;
    auto& t = *active;
    const int i = int(t.meta[0]++);
    if (i >= 160) std::abort();
    const double event[]{double(line),a,b,c,d,e};
    std::memcpy(t.events[i], event, sizeof(event));
    if (line == 56) t.state[int(a)][9] = b;
    if (line == 37) t.meta[10] = a;
    if (line == 38) t.meta[11] = a;
}
static double evidence_score(double value, int w, int s) {
    record(96,w,s,value);
    return value;
}
#include "policies.hpp"
#include "arena.hpp"

static std::unique_ptr<Arena> trial;
static int task, key;
static uint32_t logbook[20000][4][4];

extern "C" void begin_trial(int problem, int seed) {
    if (problem < 0 || problem >= 6 || seed < 9600 || seed >= 9728) std::abort();
    task = problem;
    key = seed;
    trial.reset(new Arena(problem,seed));
}

static void before(Arena& run, int m) {
    auto& p = run.players[m];
    active = &records[m];
    auto& r = *active;
    r.meta[0]=r.meta[10]=r.meta[11]=0;
    r.meta[7]=run.phase;
    r.meta[8]=run.world.arms;
    r.meta[9]=run.turn;
    for (int i=0; i<p.k; i++) {
        auto& s = r.state[i];
        s[0]=run.world.odds[run.phase][i];
        s[1]=p.win[i]; s[2]=p.lose[i]; s[3]=p.last[i]; s[4]=run.picks[m][i];
    }
}
static void after(Arena& run, int m, int choice) {
    auto& p = run.players[m];
    auto& r = *active;
    r.meta[1]=choice/2;
    r.meta[2]=choice%2;
    r.meta[3]=run.paid[m];
    r.meta[4]=run.regret[m];
    r.meta[5]=p.resets;
    r.meta[6]=rescaled;
    for (int i=0;i<p.k;i++){
        auto& s = r.state[i];
        s[5]=p.win[i]; s[6]=p.lose[i]; s[7]=p.last[i]; s[8]=run.picks[m][i];
    }
    active=nullptr;
}

// Stop 0 seeks to a round. Other modes stop on the first actual schedule
// change, stale-arm retest or detected change, respectively.
extern "C" int advance_to(int target, int stop, int side) {
    if (!trial || target<1 || target>20000 || side<0 || side>3) std::abort();
    if (target < trial->turn) begin_trial(task, key);
    auto& run = *trial;
    while (run.turn < target) {
        const int index = run.turn, phase = run.phase;
        const bool trace = (index+1==target || stop);
        const int resets = run.players[side].resets;
        run.begin();
        for (int m=0;m<4;++m) {
            rescaled=0;
            if (trace) before(run,m);
            int value = run.play(m);
            if (trace) after(run,m,value);
            auto& entry=logbook[index][m];
            entry[0]=value;
            entry[1]=run.paid[m];
            entry[2]=run.regret[m];
            entry[3]=run.players[m].resets;
        }
        ++run.turn;
        if (stop==1 && run.phase!=phase) break;
        if (stop==2 && records[side].meta[6]) break;
        if (stop==3 && run.players[side].resets!=resets) break;
    }
    return run.turn;
}
extern "C" double *trace_for(int m) {return records[m].meta;}
extern "C" uint32_t *history_ptr() {return logbook[0][0];}

#ifndef __wasm__
int main(int argc,char **argv){
    if(argc!=3) return 1;
    begin_trial(std::atoi(argv[1]),std::atoi(argv[2]));
    advance_to(20000,0,0);
    return std::fwrite(logbook,sizeof(logbook),1,stdout)==1 ? 0 : 2;
}
#endif
