// Native re-evaluation of browser inputs, with the original flight code.
// Transport is one JSON configuration line, initial frame, gate layout and the
// sequence of observed frames. Numeric data is IEEE-754 float32, little-endian.
#include <algorithm>
#include <array>
#include <cstdint>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <sstream>
#include "racing.cpp"

namespace {
using Sample = std::array<float,65>;
void receive(float* dst,int count) {
  if(!std::cin.read(reinterpret_cast<char*>(dst),count*sizeof(float)))
    throw std::runtime_error("incomplete flight");
  for(int i=0;i<count;i++)if(!std::isfinite(dst[i]))throw std::runtime_error("nonfinite sample");
}

struct Error {
  int first=0, changed=0, over=0;
  double peak=0;
  template<typename T> void compare(int tick,const T& a,const float* b,int n){
    double largest=0;
    for(int j=0;j<n;j++){
      if(!std::isfinite(a[j]))throw std::runtime_error("nonfinite result");
      largest=std::max(largest,std::abs(double(a[j])-b[j]));
    }
    if(largest>0){++changed;if(!first)first=tick;}
    if(largest>.01)++over;
    peak=std::max(peak,largest);
  }
  void print()const{
    std::cout<<","<<changed<<","<<first<<","<<peak<<","<<over;
  }
};

racing::State decode(const Sample& frame){
  racing::State s;
  for(int k=0;k<3;++k){
    s.x[k]=frame[6+k];
    s.v[k]=frame[9+k];
    s.rates[k]=frame[12+k];
  }
  for(int k=0;k<4;++k){
    s.q.coeffs()[k]=frame[18+k];s.motors[k]=frame[22+k];
  }
  return s;
}

void paired(const std::string& row){
  std::istringstream input(row);
  auto instance=lab::race(Json::parse(input));
  auto& r=static_cast<lab::Race&>(*instance);
  const auto& c=r.course;
  Sample prev,frame;
  receive(prev.data(),65);
  if(prev[0]!=0||prev[4]!=c.gates.size()||prev[5]!=c.steps)throw std::runtime_error("layout");
  Error layout,start,sensor,pilot,position,velocity,attitude,rates,speeds;
  for(const auto& g:c.gates) {
    float web[4],native[4]={g.x[0],g.x[1],g.x[2],g.yaw};
    receive(web,4);
    layout.compare(1,native,web,4);
  }
  const auto& s=c.start;
  start.compare(1,s.x,prev.data()+6,3);
  start.compare(1,s.v,prev.data()+9,3);
  start.compare(1,s.rates,prev.data()+12,3);
  start.compare(1,s.q.coeffs(),prev.data()+18,4);
  start.compare(1,s.motors,prev.data()+22,4);
  const auto& cfg=c.params;
  float params[]={cfg.mass,cfg.thrust,cfg.lag,cfg.drag};
  start.compare(1,cfg.wind,prev.data()+15,3);
  start.compare(1,params,prev.data()+26,4);
  if(start.changed||layout.changed)throw std::runtime_error("initial state, parameters or gates differ");
  int verdicts=0,updates=0;
  for(int k=1;k<=c.steps;++k){
    receive(frame.data(),65);
    if(frame[0]!=k)throw std::runtime_error("flight step index");
    auto state=decode(prev);
    auto i=size_t(prev[1])%c.gates.size();
    // The same state and target. No residual from the previous comparison.
    auto obs=r.alternate?procedural::observe(state,*r.alternate,i):racing::observe(state,c,i);
    sensor.compare(k,obs,frame.data()+30,20);
    // The same sequence of observations. Each pilot retains its own internal memory.
    racing::Observation web;
    std::copy_n(frame.data()+30,20,web.begin());
    auto action=r.useCompact?r.compact(web):r.perf(web);
    pilot.compare(k,action,frame.data()+50,4);
    // The same state AND the same four commands on this tick.
    racing::Action commands;
    std::copy_n(frame.data()+50,4,commands.begin());
    auto next=racing::advance(state,commands,cfg);
    position.compare(k,next.x,frame.data()+58,3);
    if(!frame[55]&&k<c.steps){
      ++updates;
      velocity.compare(k,next.v,frame.data()+9,3);
      attitude.compare(k,next.q.coeffs(),frame.data()+18,4);
      rates.compare(k,next.rates,frame.data()+12,3);
      speeds.compare(k,next.motors,frame.data()+22,4);
    }
    auto inspect=[&](const auto& v){
      int cause=!v.failure?0:!std::strcmp(v.failure,"gate")?1:!std::strcmp(v.failure,"ground")?2:3;
      if(v.pass!=bool(frame[54])||cause!=frame[55])++verdicts;
    };
    if(r.alternate)inspect(procedural::judge(*r.alternate,i,state,next));
    else inspect(racing::judge(c,i,state,next));
    prev=frame;
    if(frame[2])break;
  }
  if(!prev[2])throw std::runtime_error("flight missing terminal state");
  std::cout<<int(prev[0])<<","<<updates<<","<<verdicts;
  for(auto e:{sensor,pilot,position,velocity,attitude,rates,speeds})e.print();
  std::cout<<"\n";
}
}

int main(){
  std::cout<<std::setprecision(10);
  for(std::string line;std::getline(std::cin,line);)paired(line);
  return 0;
}
