// Browser adapter for Jiayi Weng's released go/6.3/selected/solution.h.
// Source revision, checksums and deterministic build flags are in build.py.
// The browser verifies the published file before supplying it to this module.
#include <stdlib.h>  // board.h uses the global integer abs()
#include "solution.h"
#include <memory>
#include <streambuf>
#include <istream>
#include <vector>
#include <array>

namespace {
using namespace go19;
constexpr size_t policy_size = 36548684;
struct Input final : std::streambuf {
  explicit Input(std::vector<char>& data) {
    auto begin=data.data();
    setg(begin,begin,begin+data.size());
  }
  bool consumed() const {return gptr()==egptr();}
};
std::vector<char> bytes;
learner::Model model;
std::unique_ptr<learner::Player> player;
Board board;
History history;
bool ready=false;
std::array<uint8_t,361> stones;
std::array<uint8_t,362> legal;
std::array<int32_t,362> counts;
std::array<float,362> priors;
int sims=0, branches=0;
}
#define EX(name) extern "C" __attribute__((export_name(#name)))

EX(allocate) char* allocate_policy() {
  if(ready)return nullptr;
  bytes.resize(policy_size);
  return bytes.data();
}
EX(load) int load_policy() {
  if(ready||bytes.size()!=policy_size)return 0;
  Input input(bytes);
  std::istream in(&input);
  model.load(in);
  ready = in.good() && input.consumed()
      && model.lograte.size()==learner::Feature::Z && model.responses.size()==learner::ReplySize
      && !model.land.forest.nodes.empty() && model.land.territory.size()==learner::Influence::bins;
  std::vector<char>().swap(bytes);
  return ready?model.land.forest.nodes.size():0;
}
EX(reset) int reset_game(uint32_t seed) {
  if(!ready)return 0;
  board=Board();
  history.fill({});
  player=std::make_unique<learner::Player>(model,seed);
  sims=branches=0;counts.fill(0);priors.fill(0);
  return 1;
}
EX(stones) const uint8_t* read_board(){
  for(int i=0;i<361;++i)stones[i]=board.color[point(i)];
  return stones.data();
}
EX(legal) const uint8_t* read_legal(){
  for(int i=0;i<=361;++i)legal[i]=board.legal(point(i),history);
  return legal.data();
}
EX(ply) int ply(){return board.ply;}
EX(passes) int passes(){return board.passes;}
EX(turn) int turn(){return board.us();}
EX(finished) int finished(){return board.done()||board.ply>=limit;}
EX(area) int score_area(){return board.area();}
EX(komi) float read_komi(){return go19::komi;}
EX(play) int play_move(int i){
  if(!player||i<0||i>361||!board.legal(point(i),history))return -1;
  const int before=board.occupied;
  board.play(point(i),history);
  player->advance(point(i));
  return before+(i!=361)-board.occupied;
}
// Deterministic GTP genmove in upstream go/main.cc picks the first maximum
// in padded board order, where pass precedes every intersection.
EX(search) int choose_move(int budget){
  if(!player||finished()||budget<1||budget>learner::cfg::simax)return -1;
  task::Counts root{};
  sims=player->search(board,history,budget,root);
  if(sims<0||sims>budget)return -1;
  priors.fill(0);
  const auto* tree=player->tree;
  branches=tree?tree->k:0;
  for(int j=0;j<branches;++j) {
    const auto& edge=tree->e[j];
    priors[go19::index(edge.p)]=edge.prior;
  }
  int best=-1;
  for(int p=0;p<extent;++p){
    if(root[p]<0||(root[p]&&!board.legal(p,history)))return -1;
    if(root[p]&&(best<0||root[p]>root[best]))best=p;
  }
  for(int i=0;i<=361;++i)counts[i]=root[point(i)];
  return best<0?-1:go19::index(best);
}
EX(counts) const int32_t* read_counts(){return counts.data();}
EX(priors) const float* read_priors(){return priors.data();}
EX(simulations) int read_simulations(){return sims;}
EX(branches) int read_branches(){return branches;}
