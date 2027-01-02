// One fresh WASI instance per run. Inputs follow the original console format.
// Send copied route IDs to the host at logged points only.
#include <sstream>
#include <type_traits>
#include <vector>

extern "C" __attribute__((import_module("gallery"),import_name("receive")))
void receive(int line, int count, int round, int incumbent, int reset,
             int a, int b, int c, int d, const int* points, int size);
namespace gallery {
int iteration, best;
bool selected, fresh, captured_repair;
void attempt(int i, bool reset, int value) {
    iteration=i;
    fresh=reset;
    selected=i<=2 || (!reset && !captured_repair);
    captured_repair|=!reset;
    best=value;
}

template<class Paths>
void save(int line, long long count, const Paths& paths,
          int a=0,int b=0,int c=0,int d=0) {
    int slots[512], k=0;
    if constexpr (std::is_same_v<typename Paths::value_type,int>) {
        for(int id:paths) slots[k++]=id;
        slots[k++]=-1;
    } else {
        for(const auto& path:paths) {
            if(path.empty()) continue;
            for(int id:path) slots[k++]=id;
            slots[k++]=-1;
        }
    }
    receive(line, int(count), iteration,best,int(fresh),a,b,c,d,slots,k);
}
}
#define main benchmark
#include "kernel.cpp"
#undef main

char payload[65536];
std::string answer;
extern "C" char* address(){return payload;}
extern "C" const char* dispatch(int method,int seed,int multiplier){
    std::istringstream input(payload);
    std::ostringstream output;
    auto ib=std::cin.rdbuf(input.rdbuf());
    auto ob=std::cout.rdbuf(output.rdbuf());
    std::string a=std::to_string(method),b=std::to_string(seed),c=std::to_string(multiplier);
    char prog[]="solve";
    char* argv[]={prog,a.data(),b.data(),c.data(),nullptr};
    benchmark(4,argv);
    std::cin.rdbuf(ib);
    std::cout.rdbuf(ob);
    answer=output.str();
    return answer.c_str();
}
