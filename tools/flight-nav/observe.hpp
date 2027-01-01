// SPDX-License-Identifier: GPL-3.0-only
// Read-only instrumentation for the native simulator and its browser build.
#pragma once
#include <array>
#include <vector>
#include <cmath>
#include <cstdint>
namespace trace_flight {
using Channels = std::array<std::vector<float>, 12>;
inline Channels buf;
inline int actor=0;
inline bool active=false;
inline int count(int i,int n=1){return int(buf[i].size())/n;}
inline void begin() {
    for(auto &v:buf) v.clear();
    actor=0;
    active=true;
}
inline const float* read(int channel,int& n) {
    if(channel < 0 || channel>=int(buf.size())) return nullptr;
    n=int(buf[channel].size());
    return buf[channel].data();
}
template<class... Num> inline void append(int id,Num... x) {
    if(!active)return;
    auto &b=buf[id];
    (b.push_back(float(x)),...);
}
// Each event points to exactly the motor substeps and candidates completed so far.
inline void event(int id,double a=0,double b=0,double c=0,double d=0) {
    append(0,id,a,b,c,d,actor,count(6,17),count(2,5));
}
template<class Pair> inline void xy(int id,const Pair& a) {event(id,a.x(),a.y());}
template<class Vec> inline void xyz(int id,const Vec& a) {event(id,a.x(),a.y(),a.z());}
template<class Vec> inline void point(int channel,const Vec& v) {append(channel,v.x(),v.y(),v.z());}
template<class Pair> inline void path(const Pair& x,double z) {append(1,x.x(),x.y(),z);}
inline void candidate(int i,double score,double risk,bool record) {
    append(2,i,count(1,3),score,risk,record?1:0);
}
template<class Hit> inline void moving(const Hit& p,double z,const Hit& v,int age=0) {
    append(4,p.x(),p.y(),z,v.x(),v.y(),age);
}
template<class Scene> inline void depth(const Scene& s) {
    buf[3].assign(s.begin(),s.end());
}
template<class State,class Ref> inline void control(const State& o,const Ref& u) {
    append(7,actor,o.sim_time);
    point(7,o.pos);point(7,o.vel);point(7,o.acc);point(7,o.omega);
    append(7,o.quat.x(),o.quat.y(),o.quat.z(),o.quat.w());
    point(7,u.des_pos);point(7,u.des_vel);point(7,u.des_acc);
    append(7,u.des_yaw,u.des_yaw_dot);
}
template<class RPM,class Current,class State> inline void step(const RPM& cmd,const Current& rpm,const State& o) {
    append(6,actor);
    point(6,o.pos);
    append(6,o.quat.x(),o.quat.y(),o.quat.z(),o.quat.w(),o.vel.norm());
    append(6,cmd[0],cmd[1],cmd[2],cmd[3],rpm[0],rpm[1],rpm[2],rpm[3]);
}
}
