// Use the browser's actual stopping decisions, no browser packing data.
#include <algorithm>
#include <cmath>
#include <iostream>
#include <ctime>
#include <string>
#include <random>
#include <vector>
#include <array>
#include <fstream>
static std::ifstream cuts("cutoffs.txt");
static int replay(int line){
    static int remaining;
    if(line==64){if(!(cuts>>remaining))std::abort();return 0;}
    if(line==15 && remaining-- > 0)return 0;
    return CLOCKS_PER_SEC;
}
#define clock() replay(__LINE__)
#include "pack.cpp"
