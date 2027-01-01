// LV Robotics Lab counterfactual on Xijie Huang's QuadRace.
// Keep two isolated racing sessions. For one, replace only the invocation
// of the controller with a read of four motor targets from the baseline.
// Both sessions use the original force model and gate judge.
extern "C" {
int raceAir(float x,float y){
  if(!race||session->done||!std::isfinite(x)||!std::isfinite(y))return -1;
  race->course.params.wind[0]=x;
  race->course.params.wind[1]=y;
  return 0;
}

int racePlay(float a0,float a1,float a2,float a3){
  if(!race||session->done)return -1;
  const racing::Action a={a0,a1,a2,a3};
  for(float v:a)if(!std::isfinite(v)||std::abs(v)>1)return -2;
  auto& p=race->p;
  const auto& course=race->course;
  const auto& alternate=race->alternate;
  const auto i=p.gates%course.gates.size();
  tap::t.reset();
  tap::motors(2001,a);
  const auto next=racing::advance(p.s,a,course.params);
  tap::advance(1039,next.x);
  racing::Verdict verdict;
  if(alternate){
    auto v=procedural::judge(*alternate,i,p.s,next);
    verdict={v.pass,v.failure,v.error,v.margin};
  }else verdict=racing::judge(course,i,p.s,next);
  tap::judge(alternate?1043:1044,verdict);
  ++p.tick;
  if(verdict.pass){++p.gates;tap::log(1046,p.gates);}
  if(!verdict.failure&&p.tick<course.steps){p.s=next;tap::v(1047,p.s.x);}
  if(verdict.failure)p.status=2;
  else if(size_t(p.gates)==course.laps*course.gates.size())p.status=1;
  else if(p.tick>=course.steps)p.status=3;
  session->done=p.status;tap::log(1051,p.tick,p.status,p.gates);
  inspect();
  return p.status;
}
}
