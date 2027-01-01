// Browser adapter for Jiayi Weng's match and development Go players.
// See build.py for the four match builds and rounds/ for the development players.
// The browser verifies the published file before supplying it to this module.
#include <stdlib.h>  // board.h uses the global integer abs()
#ifdef GO_REVISION
#include "rounds/observe.hh"
#endif
#include "solution.h"
#include <memory>
#include <streambuf>
#include <istream>
#include <vector>
#include <array>

#ifdef GO62_SELECTED
// solution.h has two constant lookup tables. Compute log in the 1,025-entry
// forest odds table with a double intermediate, then round once to float.
// Calls while loading data are different: the model converts the fitted bin
// counts to log ratios at runtime, using the ordinary single-precision logf.
// This distinction is independent of seed, board, or game record.
static bool reading_model = false;
extern "C" float __real_logf(float);
extern "C" float __wrap_logf(float value) {
  if(reading_model) return __real_logf(value);
  return static_cast<float>(std::log(static_cast<double>(value)));
}
// capped_log uses log1pf at integers 0..64. The WASI implementation rounds
// differently at 6, 46 and 48. A double intermediate followed by a single
// cast agrees with the high-precision value for every entry of this table.
extern "C" float __wrap_log1pf(float value) {
  return static_cast<float>(std::log1p(static_cast<double>(value)));
}
#endif

namespace {
using namespace go19;
#if defined(GO_REVISION)
size_t policy_size=0;
#elif defined(GO62_START) || defined(GO63_START)
constexpr size_t policy_size = 0;
#elif defined(GO62_SELECTED)
constexpr size_t policy_size = 44283920;
#else
constexpr size_t policy_size = 36548684;
#endif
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

#ifdef GO_REVISION
EX(allocate) char* allocate_policy(size_t length) {
  if(ready || length>64u*1024u*1024u)return nullptr;
  policy_size=length;
#else
EX(allocate) char* allocate_policy() {
  if(ready)return nullptr;
#endif
  bytes.resize(policy_size);
  return bytes.data();
}
EX(load) int load_policy() {
  if(ready||bytes.size()!=policy_size)return 0;
#if defined(GO62_START) || defined(GO63_START)
  ready=true;  // Both upstream Model::load implementations are empty.
  return 1;
#else
#ifdef GO_REVISION
  if(bytes.empty()){ready=true; return 1;}
#endif
  Input input(bytes);
  std::istream in(&input);
#ifdef GO62_SELECTED
  reading_model = true;
#endif
  model.load(in);
#ifdef GO62_SELECTED
  reading_model = false;
#endif
#if defined(GO_REVISION)
  ready = !in.fail() && input.consumed();
  std::vector<char>().swap(bytes);
  return ready?1:0;
#elif defined(GO62_SELECTED)
  ready = !in.fail() && input.consumed() && model.current_policy &&
      model.bins.size()==learner::Features::total && model.ownership.joints.ready();
  std::vector<char>().swap(bytes);
  return ready?1:0;
#else
  ready = in.good() && input.consumed()
      && model.lograte.size()==learner::Feature::Z && model.responses.size()==learner::ReplySize
      && !model.land.forest.nodes.empty() && model.land.territory.size()==learner::Influence::bins;
  std::vector<char>().swap(bytes);
  return ready?model.land.forest.nodes.size():0;
#endif
#endif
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
  if(!player||finished()||budget<1||budget>3072)return -1;
  task::Counts root{};
#ifdef GO_REVISION
  ah_view::begin();
#endif
  sims=player->search(board,history,budget,root);
  if(sims<0||sims>budget)return -1;
  priors.fill(0);
#if defined(GO_REVISION)
  ah_view::scores(6,0,root);
  branches=0;
  for(int p=0;p<extent;++p)if(root[p])++branches;
#elif defined(GO62_START)
  branches=0;
  for(int p=0;p<extent;++p)if(root[p])++branches;
#elif defined(GO62_SELECTED)
  const auto& edges=player->nodes[player->root].children;
  branches=edges.size();
  for(const auto& edge:edges)priors[go19::index(edge.move)]=edge.prior;
#else
#if defined(GO63_START)
  const auto* tree=player->pool.empty()?nullptr:player->pool.front().get();
#else
  const auto* tree=player->tree;
#endif
  branches=tree?tree->k:0;
  for(int j=0;j<branches;++j) {
    const auto& edge=tree->e[j];
    priors[go19::index(edge.p)]=edge.prior;
  }
#endif
  int best=-1;
  for(int p=0;p<extent;++p){
    if(root[p]<0||(root[p]&&!board.legal(p,history)))return -1;
    if(root[p]&&(best<0||root[p]>root[best]))best=p;
  }
  for(int i=0;i<=361;++i)counts[i]=root[point(i)];
#ifdef GO_REVISION
  ah_view::scores(7,0,root);
#endif
  return best<0?-1:go19::index(best);
}
EX(counts) const int32_t* read_counts(){return counts.data();}
EX(priors) const float* read_priors(){return priors.data();}
EX(simulations) int read_simulations(){return sims;}
EX(branches) int read_branches(){return branches;}
