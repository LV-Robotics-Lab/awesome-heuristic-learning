// Single-job interface. Methods, seed formula and limits match pp.cpp.
#include <sstream>
#include "pp.cpp"
static char input[65536];
static int length;
extern "C" char *buffer(){return input;}
extern "C" int size(){return length;}
extern "C" const int *dispatch(int option){
    istringstream data(input);
    auto *prev=cin.rdbuf(data.rdbuf());
    Map m;
    if(!m.load())abort();
    m.index();
    Sipp s(m);
    string kind;int id,n;
    cin>>kind>>id>>n;vector<Pair>a(n);
    for(auto &e:a)cin>>e.s>>e.g;
    cin.rdbuf(prev);
    Planner trial(m,s,a);
    string method=array<string,3>{"risk","s_repair","volume"}[option];
    ostringstream report,paths;
    logbook.clear();
    trial.run(method,371+(kind=="random"?11:43)*n+id*257,4,240000,report,paths);
    length=logbook.size();
    return logbook.data();
}
