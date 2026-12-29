// Offline oracle for the 6.2 browser port. Compile against the pinned starter.
// Mirror go/main.cc's GTP genmove tie break. The sampled training mode differs.
#include "solution.h"
#include <iostream>
int main() {
  using namespace go19;
  for(int seed=1;seed<=4;++seed) {
    Board b;
    History h{};
    learner::Model model;
    learner::Player player(model,seed);
    while(!b.done() && b.ply<limit) {
      task::Counts out{};
      player.search(b,h,3072,out);
      int chosen=0;
      for(int i=0;i<361;++i) {
        int p=point(i);
        if(out[p]>out[chosen])chosen=p;
      }
      if(!out[chosen] || !b.legal(chosen,h))return 1;
      b.play(chosen,h);
      player.advance(chosen);
      std::cout << seed << ' ' << b.ply << ' ' << go19::index(chosen)
                << ' ' << b.area()-komi << ' ' << b.passes;
      for(int i=0;i<362;++i)std::cout << ' ' << out[point(i)];
      std::cout << '\n';
    }
    if(!b.done())return 2;
  }
}
