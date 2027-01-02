// Compile the untouched kernel. Reuse only the browser's stopping criteria.
#include <algorithm>
#include <array>
#include <cassert>
#include <cmath>
#include <cstdlib>
#include <ctime>
#include <iostream>
#include <vector>
#include <random>
#include <numeric>
static clock_t replay(int line) {
    static int remaining=std::atoi(std::getenv("CHECKS"));
    if(line==START_LINE)return 0;
    return remaining-- > 0?0:CLOCKS_PER_SEC;
}
#define clock() replay(__LINE__)
#include "original.cpp"
