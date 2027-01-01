// The race loop, flight controller, integrator and acceptance test are upstream.
// These hooks observe selected statements after they execute. The inner flight
// forecasts get their own counters and never advance the arena.
#pragma once
#include <array>
#include <cmath>
#include <cstdlib>
#include <cstring>
#include <stdexcept>

namespace tap {
constexpr int width=6, capacity=2048;
struct Tape {
  int n=0, previews=0, previewSteps=0, costs=0;
  bool forecast=false;
  float lines[width*capacity];
  float inputs[20], action[4], trial[3];
  // Each inner call of control() in preview produces one trial position.
  static constexpr int pathLimit=65536;
  float path[3*pathLimit];
  int passed=0, error=0;
  float margin=0, distance=0;
  void reset() {
    n=previews=previewSteps=costs=passed=error=0;
    margin=distance=0;
    forecast=false;
  }
};
inline Tape t;
inline void log(int line, float x=0, float y=0, float z=0, float w=0, float q=0){
  if(t.forecast)return;
  if(t.n==capacity)throw std::runtime_error("race trace overflow");
  float* v=t.lines+(t.n++)*width;
  v[0]=line;v[1]=x;v[2]=y;v[3]=z;v[4]=w;v[5]=q;
}
template<class X> inline void v(int line, const X& a, float arg=0, float other=0){
  log(line,a[0],a[1],a[2],arg,other);
}
template<class X> inline void four(int line, const X& a){
  log(line,a[0],a[1],a[2],a[3]);
}
template<class X> inline void observe(int line, const X& a) {
  for(int i=0;i<20;++i)t.inputs[i]=a[i];
  v(line,a);
}
template<class X> inline void motors(int line,const X& a) {
  for(int i=0;i<4;++i)t.action[i]=a[i];
  four(line,a);
}
template<class X> inline void advance(int line,const X& x) {
  for(int i=0;i<3;++i)t.trial[i]=x[i];
  v(line,x);
}
template<class X> inline void judge(int line,const X& r) {
  t.passed=r.pass;
  t.error=!r.failure?0:!std::strcmp(r.failure,"gate")?1:!std::strcmp(r.failure,"ground")?2:3;
  t.distance=r.error;t.margin=r.margin;
  log(line,t.passed,t.error,t.distance,t.margin);
}
template<class X> inline void virtualStep(const X& p) {
  if(!t.forecast || t.previewSteps==Tape::pathLimit)
    throw std::runtime_error("invalid prediction sample");
  for(int i=0;i<3;i++)t.path[t.previewSteps*3+i]=p[i];
  ++t.previewSteps;
}
struct Forecast {
  int before;
  Forecast():before(t.previewSteps){++t.previews;t.forecast=true;}
  ~Forecast(){
    t.forecast=false;
    log(259,t.previews,t.previewSteps-before);
  }
};
}
