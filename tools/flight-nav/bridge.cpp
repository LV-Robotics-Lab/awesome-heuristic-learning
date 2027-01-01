// SPDX-License-Identifier: GPL-3.0-only
// Thin I/O bridge for the published Python simulator. The race has its own module.
#include "lab.hpp"
#include <iostream>
#include <string>
#include <cstdio>
#include <cstring>

namespace lab {
Instance race(const Json&) { throw std::runtime_error("Open QuadRace for this task"); }
}

extern "C" {
const char *start_session(const char *);
const char *advance_session();
const float *values(int, int *);
static int count;
const float *read_result(int which) {
    count = 0;
#ifdef FLIGHT_PROBES
    if (which >= 3) return trace_flight::read(which - 3, count);
#endif
    return values(which, &count);
}
int result_count() { return count; }
const char *open_flight(const char *config) {
#ifdef FLIGHT_PROBES
    trace_flight::begin();
#endif
    return start_session(config);
}
const char *fly_tick() {
#ifdef FLIGHT_PROBES
    trace_flight::begin();
#endif
    return advance_session();
}
}

#ifndef __EMSCRIPTEN__
// Same sequence of API calls as python/hl_sim.py. Frame[10] is wall-clock time.
static void dump(int which) {
    auto p=read_result(which);
    fwrite(&count,sizeof(int),1,stdout);
    if(!count) return;
    if (which==0) {
        std::vector<float> a(p,p+count);
        a[10]=0;
        fwrite(a.data(),sizeof(float),count,stdout);
    } else fwrite(p,sizeof(float),count,stdout);
}
int main() {
    std::string line;
    while(std::getline(std::cin,line)) {
        int task = std::stoi(line.substr(0,1));
        float limit = task==3 ? 480.f : 120.f;
        if(auto e=open_flight(line.c_str()+1)) {std::cerr<<e<<"\n"; return 2;}
        dump(1);
        for(;;) {
            dump(0); dump(2);
            auto p=read_result(0);
            if(p[11] || p[8] >= limit) break;
            if(auto e=fly_tick()) {std::cerr<<e<<"\n";return 2;}
        }
        fflush(stdout);
    }
    return 0;
}
#endif
