// Each depth keeps the most recent invocation plus its visited siblings.
// When a depth limit returns, these are exactly the final descending branch.
struct Child {
    int next,tile,before,after,h2,line,conflict,ok;
};
struct Visit {
    int h,hole,prev,before,count,seen,gate;
    Child children[4];
};
Visit trail[121];
int lastDepth, roundCount, initialized=-1;
int input[16];
vector<int> output, rounds;
extern "C" int* puzzleInput(){return input;}
extern "C" int* puzzleData(){return output.data();}
void readInput() {
    for(int i=0;i<16;i++) {board[i]=input[i];loc[input[i]]=i;}
}
void keepRound(long long begin) {
    ++roundCount;
    rounds.insert(rounds.end(),{limitDepth,int(begin),int(expanded),lastDepth+1});
    for(int i=0;i<=lastDepth;i++) {
        const auto &v=trail[i];
        rounds.insert(rounds.end(),{v.h,v.hole,v.prev,v.before,v.count,v.seen,v.gate});
        for(int j=0;j<v.count;j++){
            const auto &c=v.children[j];
            rounds.insert(rounds.end(),{c.next,c.tile,c.before,c.after,c.h2,c.line,c.conflict,c.ok});
        }
    }
}
// A separate post-search probe evaluates selected positions using the same tables.
// Queries never change the queue, threshold, move order or search decisions.
extern "C" int puzzleRead() {
    readInput();int taxicab=0;
    for(int t=1;t<16;t++)taxicab+=dist[t][loc[t]];
    output={taxicab};
    for(int i=0;i<8;i++)output.push_back(conflicts(i));
    output.push_back(setupBoard());
    for(int k=0;k<2*banks;k++) {
        output.push_back(maps[k].sum);
        for(int g=0;g<3;g++) {
            auto key=maps[k].states[g];
            output.push_back(int(key));
            output.push_back(costs[3*(k/2)+g][key]);
        }
    }
    return int(output.size());
}
