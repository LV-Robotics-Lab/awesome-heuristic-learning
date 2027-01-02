// Search observations only. Never draw from the random stream or modify a decision.
struct Observation {
    int cost=0, parent=0, a=-1, b=-1, step=0, restart=0, until=0;
    int trial=-1, rule=-1, allowed=1, chosen=0, best=0, frontload=0, kick=0, before=0;
    vector<short> next;
    V dispatch, path;
};
vector<Observation> records;
V output, changes, critical, info, visits;
int input[2002];
bool inspecting=false;
extern "C" int* shopInput(){return input;}
extern "C" int* shopData(){return output.data();}

