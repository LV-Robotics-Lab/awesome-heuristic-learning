// Compile in two modes. The reference includes the untouched author's racing.cpp.
// The probe includes a generated copy with read-only calls to tap:: added.
#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <iomanip>
#include <iostream>
#include <sstream>
#include "probe.hpp"
#include "racing.cpp"

namespace {
lab::Instance session;
lab::Race* race=nullptr;
char input[65536];
float result[72], geometry[4*32];
std::string lastError;
void inspect(){
  const auto& p=race->p;
  const auto& s=p.s;
  const auto& course=race->course;
  auto& r=tap::t;
  result[0]=p.tick; result[1]=p.gates;result[2]=p.status;
  result[3]=course.laps;result[4]=course.gates.size();result[5]=course.steps;
  for(int i=0;i<3;++i){
    result[6+i]=s.x[i];result[9+i]=s.v[i];result[12+i]=s.rates[i];
    result[15+i]=course.params.wind[i];
  }
  for(int i=0;i<4;++i){
    result[18+i]=s.q.coeffs()[i];result[22+i]=s.motors[i];
  }
  result[26]=course.params.mass;result[27]=course.params.thrust;
  result[28]=course.params.lag;result[29]=course.params.drag;
  if(!p.tick){std::fill(result+30,result+72,0);return;}
  std::copy_n(r.inputs,20,result+30);
  std::copy_n(r.action,4,result+50);
  result[54]=r.passed;result[55]=r.error;
  result[56]=r.margin;result[57]=r.distance;
  std::copy_n(r.trial,3,result+58);
  result[61]=r.n;result[62]=r.previews;result[63]=r.previewSteps;
  result[64]=r.costs;
}
}

extern "C" {
char* raceInput(){return input;}
float* raceState(){return result;}
float* raceGates(){return geometry;}
float* raceTrace(){return tap::t.lines;}
float* racePath(){return tap::t.path;}
int raceOpen(int size){
  try{
    if(size<=0||size>=sizeof(input))return -1;
    std::istringstream stream(std::string(input,size));
    session=lab::race(Json::parse(stream));
    race=static_cast<lab::Race*>(session.get());
    if(race->course.gates.size()>32)return -2;
    int k=0;
    for(const auto& g:race->course.gates){
      geometry[k++]=g.x[0];geometry[k++]=g.x[1];geometry[k++]=g.x[2];geometry[k++]=g.yaw;
    }
    tap::t.reset();inspect();
    return 0;
  }catch(const std::exception& e){lastError=e.what();return -3;}
}
int raceStep(){
  if(!race || session->done)return -1;
  try{
    tap::t.reset();
    session->tick();inspect();
    return session->done;
  }catch(const std::exception& e){lastError=e.what();return -2;}
}
}

#include "gust.hpp"

#if !defined(__EMSCRIPTEN__) && !defined(WIND_TEST)
int main(int argc,char** argv){
  std::string json;
  const bool frames=argc>1 && !std::strcmp(argv[1],"frames");
  while(std::getline(std::cin,json)){
    if(json.empty()||json.size()>=sizeof(input))return 1;
    std::memcpy(input,json.data(),json.size());
    if(raceOpen(json.size())){std::cerr<<lastError<<std::endl;return 2;}
    float peak=0;
    while(!session->done){
      if(raceStep()<0){std::cerr<<lastError<<std::endl;return 3;}
      peak=std::max(peak,race->p.s.v.norm());
      if(frames)std::cout.write(reinterpret_cast<char*>(result),30*sizeof(float));
    }
    if(!frames){
      std::cout<<std::setprecision(9)<<race->p.tick<<","<<race->p.gates<<","<<race->p.status<<","<<peak;
      for(int i=6;i<9;++i)std::cout<<","<<result[i];
      std::cout<<"\n";
    }
  }
}
#endif
