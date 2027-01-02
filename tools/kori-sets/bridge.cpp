// One isolated C++ instance times a solve and a second traces it. All exported
// state is observational. The C++ solver exclusively owns the actual decisions.
#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <ctime>
#include <iostream>
#include <numeric>
#include <random>
#include <sstream>
#include <string>
#include <vector>

extern "C" __attribute__((import_module("gallery"),import_name("now"))) double wall_ms();
extern "C" __attribute__((import_module("gallery"),import_name("receive")))
void receive(int line,int step,int score,int record,int focus,int x,int y,int z,int phase,
             const int* data,int count);
namespace gallery {
using Row=std::vector<int>;
bool replay;
int limit,checks,winner,bestRun,phase,hot,count,first,shown;
double epoch;
clock_t stamp(int line){
    if(line==START_LINE){if(!replay)epoch=wall_ms();return 0;}
    if(line==END_LINE)return replay?0:(wall_ms()-epoch)*CLOCKS_PER_SEC/1000.;
    if(replay)return ++checks<=limit?0:CLOCKS_PER_SEC;
    if(wall_ms()-epoch<BUDGET){++limit;return 0;}
    return CLOCKS_PER_SEC;
}
#ifdef COVER
// phase 0 = repair, 1 = prune, 2 = restoring the best, 3 = perturbing.
int row,pool;
void note(int line,int iter,int price,int best,int focus,const Row& v,int x=0,int y=0,int z=0){
    if(replay)receive(line,iter,price,best,focus,x,y,z,phase,v.data(),int(v.size()));
}
void begin(int iter,int part){
    phase=part;count=0;shown=0;hot=replay && (iter<2 || iter==winner);
}
void save(int iter,int current,int best,const Row& selected){
    if(!replay){winner=iter;return;}
    if(hot || iter==winner || ++first<=14)note(34,iter,current,best,-1,selected);
}
bool pickrow(size_t left){
    return hot && (count<4 || left<=3 || (count%24==0 && count<=120));
}
#else
Row ids,inverse,original;
void mapping(const Row& v){
    if(!replay)return;
    ids=v;inverse.resize(v.size());original.resize(v.size());
    for(int k=0;k<int(v.size());++k)inverse[v[k]]=k;
}
void note(int line,int moves,int value,int best,int at,const Row& v,int x=0,int y=0,int z=0){
    if(!replay)return;
    for(int j=0;j<int(v.size());++j)original[j]=v[ids[j]];
    receive(line,moves,value,best,at<0?-1:inverse[at],x,y,z,phase,original.data(),int(v.size()));
}
void save(int moves,int run,int value,const Row& v){
    if(!replay){winner=moves;bestRun=run;return;}
    if(moves==winner && run==bestRun)note(23,moves,value,value,-1,v,run);
}
bool trace(int moves){
    return replay && (moves<5 || moves==winner-1 || (moves>0 && (moves&(moves-1))==0 && moves<=32768));
}
bool branch(int run){return replay && (run<=2 || run==bestRun);}
#endif
}
#define clock() gallery::stamp(__LINE__)
#define main benchmark
#include "kernel.cpp"
#undef main
#undef clock

extern "C" int threshold(){return gallery::limit;}
extern "C" int winning(){return gallery::winner;}
extern "C" int roundId(){return gallery::bestRun;}
char payload[4194304];
extern "C" char* address(){return payload;}
std::string result;
extern "C" const char* dispatch(int method,int seed,int limit,int winner,int trial){
    gallery::replay=limit>=0;gallery::limit=std::max(0,limit);
    gallery::winner=winner;gallery::bestRun=trial;
    std::ios::sync_with_stdio(false);std::cin.tie(nullptr);
    std::istringstream input(payload);
    std::ostringstream output;
    auto ib=std::cin.rdbuf(input.rdbuf());
    auto ob=std::cout.rdbuf(output.rdbuf());
    std::string m=std::to_string(method),s=std::to_string(seed),ms=std::to_string(BUDGET);
    char prog[]="gallery";
    char* argv[]={prog,m.data(),s.data(),ms.data(),nullptr};
    benchmark(4,argv);
    std::cin.rdbuf(ib);std::cout.rdbuf(ob);
    result=output.str();
    return result.c_str();
}
