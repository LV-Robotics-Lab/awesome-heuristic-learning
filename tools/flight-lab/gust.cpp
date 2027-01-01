// Native paired control. Include the untouched upstream task, without trace
// probes. A separate instance of the published policy logs the nominal commands.
// Driving a second vehicle with those commands must recover every nominal state.
#define WIND_TEST
#include "driver.cpp"
#include <array>
#include <vector>

using Point=std::array<float,30>;

static void openAgain(const std::string& source){
  if(source.empty()||source.size()>=sizeof input)throw std::runtime_error("course size");
  std::memcpy(input,source.data(),source.size());
  if(raceOpen(source.size()))throw std::runtime_error(lastError);
}
static Point snapshot(){
  Point p{};
  std::copy_n(result,30,p.data());
  return p;
}

int main(){
  std::string line;
  while(std::getline(std::cin,line)){
    openAgain(line);
    const float wx=result[15],wy=result[16];
    std::vector<Point> points{snapshot()};
    std::vector<racing::Action> commands;
    racing::RacingPerf perf;
    racing::RacingCompact compact;
    while(!session->done){
      const auto i=race->p.gates%race->course.gates.size();
      const auto& s=race->p.s;
      auto obs=race->alternate?procedural::observe(s,*race->alternate,i):racing::observe(s,race->course,i);
      commands.push_back(race->useCompact?compact(obs):perf(obs));
      if(raceStep()<0)throw std::runtime_error(lastError);
      points.push_back(snapshot());
    }
    if(points.size()<=120)throw std::runtime_error("pulse would miss");
    const int target=int(points[100][1])%race->course.gates.size();
    const double yaw=race->course.gates[target].yaw;
    for(int gust:{0,2,-2,5,-5,10,-10}){
      float x=float(wx-gust*std::sin(yaw)),y=float(wy+gust*std::cos(yaw));
      std::cout<<gust<<","<<std::setprecision(9)<<x<<","<<y;
      for(bool copy:{false,true}){
        openAgain(line);
        while(!session->done){
          const unsigned k=race->p.tick;
          if(copy&&k>=commands.size())break;
          if(k==100)raceAir(x,y);
          if(k==120)raceAir(wx,wy);
          int status;
          if(copy){
            const auto& a=commands[k];
            status=racePlay(a[0],a[1],a[2],a[3]);
          }else status=raceStep();
          if(status<0)throw std::runtime_error("tick");
          if((!gust||k<100)&&snapshot()!=points.at(k+1))throw std::runtime_error("unforced state");
        }
        if(!gust&&(race->p.status!=int(points.back()[2])||race->p.tick+1!=int(points.size())))
          throw std::runtime_error("replay length");
        std::cout<<","<<race->p.status<<","<<race->p.tick<<","<<race->p.gates;
      }
      std::cout<<"\n";
    }
  }
}
