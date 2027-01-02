// The timed call observes only clock checkpoints. A second invocation uses
// those same cutoffs and records full decisions without spending search time.
#include <emscripten/emscripten.h>
namespace observation {
unsigned char graph[150000];
V output,answer;
bool capture=false;
double origin;
int elapsed,probes,early,late,stop,ms;
void begin(bool recording,int duration) {
    ms=duration;
    capture=recording;
    probes=0;
    if(!capture)early=late=stop=0;
}
clock_t tick() {
    int index=++probes;
    if(capture){
        if(stop && index>=stop)return ms*1000;
        if(late && index>=late)return ms*750+1;
        if(early && index>=early)return ms*125;
        return 0;
    }
    if(index==1)origin=emscripten_get_now();
    elapsed=int((emscripten_get_now()-origin)*1000);
    // Use an exact zero on the first call. This clock is relative to search start.
    if(index==1)elapsed=0;
    if(!early && elapsed>=ms*125)early=index;
    if(!late && elapsed>ms*750)late=index;
    if(!stop && elapsed>=ms*1000)stop=index;
    return elapsed;
}
void header(int initial,int score,int steps,int starts,int bound,int spectral,const V& result) {
    output={initial,score,steps,starts,bound,spectral,elapsed,probes,early,late,stop,int(result.size())};
    output.insert(output.end(),result.begin(),result.end());
}
struct Clip {
    int kind=0,begin=0,run=0,k=0;
    V board,rows;
    void reset(int id,int step,int attempt,int arg) {
        kind=id;begin=step;run=attempt;k=arg;
        board.clear();rows.clear();
    }
    void add(int a,int b=0,int c=0,int d=0,int e=0,int f=0,int g=0,int h=0,int i=0,int j=0,int k=0,int l=0){
        rows.insert(rows.end(),{a,b,c,d,e,f,g,h,i,j,k,l});
    }
    void read() {
        if(!kind||rows.empty())return;
        output.insert(output.end(),{kind,begin,run,k,int(board.size()),int(rows.size())/12});
        output.insert(output.end(),board.begin(),board.end());
        output.insert(output.end(),rows.begin(),rows.end());
    }
};
Clip reduction,seeding,current,init,shift,mirror,improved,greedy,local,spectral;
void clean(){
    for(auto c:{&reduction,&seeding,&current,&init,&shift,&mirror,&improved,&greedy,&local,&spectral})c->reset(0,0,0,0);
}
#ifdef KG_CLIQUE
void keep(int vertex,int ejected,int penalties,int pickset,int size,int a=0,int b=0,int c=0,int d=0,int e=0,int f=0,int g=0) {
    current.add(vertex,ejected,penalties,pickset,size,a,b,c,d,e,f,g);
    Clip& largest=current.kind==6?greedy:current.kind==7?local:spectral;
    if(largest.rows.empty()||size>largest.rows[largest.rows.size()-8])largest=current;
}
#endif
}
namespace obs=observation;
extern "C" unsigned char* graphInput(){return obs::graph;}
extern "C" int* graphData(){return obs::output.data();}

extern "C" int kernel(int vertices,int edges,int selected,int seed,int recording);
extern "C" int runGraph(int vertices,int edges,int selected,int seed){
    if(vertices<1||vertices>1500||edges<=0||edges>vertices*(vertices-1)/2)return 0;
    if(!kernel(vertices,edges,selected,seed,0))return 0;
    V timed=obs::output;
    if(!kernel(vertices,edges,selected,seed,1))return 0;
    if(obs::output.size()<timed.size()||!equal(timed.begin(),timed.end(),obs::output.begin()))return 0;
    return int(obs::output.size());
}
