// Standard streams feed the original CLI. One timed solve followed by a replay
// with the same clock predicates. Keep the host copies out of the timed path.
#include <algorithm>
#include <cmath>
#include <ctime>
#include <iostream>
#include <sstream>
#include <string>
#include <random>
#include <vector>
#include <array>

extern "C" __attribute__((import_module("gallery"),import_name("now")))
double wall_ms();
extern "C" __attribute__((import_module("gallery"),import_name("receive")))
void receive(int method, int line, int step, int a, int b, int c,
             const int* data, int length, int focus, int mix);

namespace gallery {
using Row=std::vector<int>;
using Sol=std::vector<Row>;
struct Scope {
    int checks=0, allowed=0, winner=0, first_pop=0;
};
Scope scopes[2];
int method, step, places, pops;
bool replay, hot, mixing, cover;
Sol fixed;
double epoch;

double stamp(int line) {
    if (line==64) {
        ++method;
        step=0;
        hot=mixing=cover=false;
        fixed.clear();
        if(!replay) epoch=wall_ms();
        return 0;
    }
    auto& scope=scopes[method];
    if(line==15) {
        ++scope.checks;
        if (replay) return scope.checks<=scope.allowed?0:CLOCKS_PER_SEC;
        const double dt=wall_ms()-epoch;
        if (dt<85) ++scope.allowed;
        return dt*CLOCKS_PER_SEC/1000.;
    }
    return replay?0:(wall_ms()-epoch)*CLOCKS_PER_SEC/1000.;
}

void save(int line, const Sol& rows, int a=0,int b=0,int c=0,
          int focus=-1,const Row* extra=nullptr) {
    if(!replay) return;
    int data[2048],length=0;
    auto add=[&](const Row& row) {
        for(int value:row)data[length++]=value;
        data[length++]=-1;
    };
    if(mixing && line>=33 && line<=48){
        for(auto& r:fixed)add(r);
        if(focus>=0)focus+=int(fixed.size());
    }
    for(auto& row:rows)add(row);
    if(extra)add(*extra);
    receive(method,line,step,a,b,c,data,length,focus,mixing && line>=33 && line<=48);
}

void attempt(int ordinal,bool from_mix=false,bool from_cover=false) {
    step=ordinal;
    mixing=from_mix;
    cover=from_cover;
    pops=0;
    auto& s=scopes[method];
    hot=replay && (step==1 || step==s.winner || (mixing && step==5)
                 || (cover && (step==11||step==s.first_pop)));
    if(hot)fixed.clear();
}
void improved(int line,const Sol& rows,int previous) {
    if(!replay)scopes[method].winner=step;
    else if(hot || int(rows.size())<previous)save(line,rows,previous,int(rows.size()));
}
void pop(const Sol& rows,int x,int y,int z) {
    auto& s=scopes[method];
    if(!replay && !s.first_pop)s.first_pop=step;
    else if(hot && pops++<4)save(140,rows,x,y,z);
}
bool showBin(size_t index,size_t left) {
    return hot && (index<3 || left<=5);
}
bool showCover(size_t count,int left,int steps) {
    return hot && (steps<=4 || left<=6 || (steps%24==0 && steps<=144));
}
void bfd(const Sol& rows,int item,int dest,int gap,int total) {
    if(!replay)return;
    ++places;
    if(places<=9 || places>=total-2 || places%(total/8)==0)
        save(22,rows,item,dest,gap,dest);
}
}

#define clock() gallery::stamp(__LINE__)
#define main benchmark
#include "kernel.cpp"
#undef main
#undef clock

char payload[16384];
std::string result;
extern "C" char* address(){return payload;}
extern "C" int threshold(int method){return gallery::scopes[method].allowed;}
extern "C" const char* dispatch(int trace){
    if(!trace){
        for(auto& s:gallery::scopes)s={};
    }else{
        for(auto& s:gallery::scopes)s.checks=0;
    }
    gallery::replay=trace;
    gallery::step=gallery::places=0;
    gallery::method=-1;
    gallery::hot=gallery::cover=gallery::mixing=false;
    gallery::fixed.clear();
    std::istringstream input(payload);
    std::ostringstream output;
    auto ib=std::cin.rdbuf(input.rdbuf());
    auto ob=std::cout.rdbuf(output.rdbuf());
    char prog[]="pack", budget[]="85", algs[]="2";
    char* argv[]={prog,budget,algs,nullptr};
    benchmark(3,argv);
    std::cin.rdbuf(ib);std::cout.rdbuf(ob);
    result=output.str();
    return result.c_str();
}
