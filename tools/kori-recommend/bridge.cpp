// Browser adapter for the fixed stream simulator in methods/recommend/run.cpp.
#include <random>
static int n;
static bool details_enabled;
static double snapshot[64];
static void mark(int id){ snapshot[34+n++]=id; }
#include "world.hpp"
#define API(name) extern "C" __attribute__((export_name(#name)))
static unsigned char packed[4804];
static World s;
static Budget *agent=nullptr;
static int env;
static char logbuf[T+1];
API(input) unsigned char *input(){return packed;}
API(unpack) void unpack(){
    s.start=packed[0]+256*packed[1]-1;
    s.old=packed[2];s.up=packed[3];
    s.history.resize(N);s.draws.resize(T*3);
    for(int i=0;i<N;i++)s.history[i]='0'+((packed[4+i/8]>>(7-i%8))&1);
    for(int i=0;i<3*T;i++)s.draws[i]='0'+((packed[196+i/2]>>(4-4*(i%2)))&15);
}
API(begin) int begin(int seed,int world,int method,int cold){
    env=world;
    delete agent;
    agent=new Budget(checks[method],seed*16u+3);
    n=0;
    if(!cold)for(int t=0;t<N;t++)agent->warm(t%3,s.history[t]-'0');
    agent->init();
    return agent->leader;
}
static char step(bool details,bool flip=false) {
    n=0;
    snapshot[31]=-1; snapshot[32]=0;
    details_enabled=details;
    auto &learner=*agent;
    int t=learner.t;
    int a=learner.choose(),g=learner.leader;
    mark(11);
    int r=s.result(env,t,a);
    if(flip)r=1-r;
    mark(12);
    if(details){
        snapshot[0]=g;snapshot[1]=a;snapshot[2]=r;snapshot[3]=learner.spent;
        copy_n(learner.score.begin(),3,snapshot+4);
        copy_n(learner.w.begin(),4,snapshot+7);
        copy_n(learner.value.begin(),3,snapshot+11);
        copy_n(learner.rates[0].begin(),3,snapshot+14);
        snapshot[17]=learner.lasthit;
        snapshot[18]=learner.last_probe;
        snapshot[19]=s.draws[t*3+a]-'0';
    }
    learner.update(a,r);
    mark(19);
    if(details){
        snapshot[20]=learner.leader;
        copy_n(learner.score.begin(),3,snapshot+21);
        copy_n(learner.w.begin(),4,snapshot+24);
        copy_n(learner.value.begin(),3,snapshot+28);
        snapshot[33]=n;
    }
    return digits[r*9+a*3+learner.leader];
}
API(tick) double *tick(int flip){ step(true,flip!=0);return snapshot; }
API(full) char *full(){
    logbuf[0]='0'+agent->leader;
    for(int i=1;i<=T;i++)logbuf[i]=step(false);
    return logbuf;
}
