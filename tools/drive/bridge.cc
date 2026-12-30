// Distinct CarRacing-v3 bridge for pybox2d 2.3.10. See NOTICE.md.
// Track geometry, joint speeds and forces arrive from the browser.
// There is no state setter after the episode has started.
#include <Box2D/Box2D.h>
#include <stdint.h>
#include <string.h>
#define API(name) extern "C" __attribute__((export_name(#name)))

namespace {
constexpr int capacity=600;
double vertices[capacity*8];
uint8_t tile[capacity]; // 1 visited, 2 color reset, high bits for current wheel contacts
float state[60];       // 6 hull values, four 10-value wheel records and counters
b2World* world=nullptr;
b2Body* hull;
b2Body* tires[4];
b2RevoluteJoint* pivots[4];
int onRoad[4],n,covered;
bool lap;

struct Contact final : b2ContactListener {
  void transition(b2Contact* c,bool start){
    auto a=(uintptr_t)c->GetFixtureA()->GetBody()->GetUserData();
    auto b=(uintptr_t)c->GetFixtureB()->GetBody()->GetUserData();
    if(a<b){auto v=b;b=a;a=v;}
    if(a<16||b>=16)return;
    const int k=int(a)-16;
    tile[k]|=2;
    if(!b)return;
    int w=int(b)-1,bit=4<<w;
    if(start){
      if(!(tile[k]&bit))++onRoad[w];
      tile[k]|=bit;
      if(!(tile[k]&1)){
        tile[k]|=1;
        ++covered;
        if(!k&&double(covered)/n>.95)lap=true;
      }
    }else if(tile[k]&bit){
      tile[k]&=~bit;
      --onRoad[w];
    }
  }
  void BeginContact(b2Contact* c) override {transition(c,true);}
  void EndContact(b2Contact* c) override {transition(c,false);}
} listener;

b2Body* moving(double x,double y,double yaw,uintptr_t id){
  b2BodyDef def;
  def.type=b2_dynamicBody;
  def.position.Set(float(x),float(y));
  def.angle=float(yaw);
  def.userData=(void*)id;
  return world->CreateBody(&def);
}

void plate(b2Body* body,const int xy[][2],int count,bool wheel=false){
  b2Vec2 p[8];
  for(int j=0;j<count;++j)p[j].Set(float(.02*xy[j][0]),float(.02*xy[j][1]));
  b2PolygonShape polygon;
  polygon.Set(p,count);
  b2FixtureDef def;
  def.shape=&polygon;
  def.density=wheel?.1f:1.f;
  if(wheel){
    def.filter.categoryBits=32;
    def.filter.maskBits=1;
  }
  body->CreateFixture(&def);
}
void position(float* s,const b2Body* b){
  auto p=b->GetPosition(),v=b->GetLinearVelocity();
  s[0]=p.x;s[1]=p.y;s[2]=b->GetAngle();
  s[3]=v.x;s[4]=v.y;s[5]=b->GetAngularVelocity();
}
void read(){
  position(state,hull);
  for(int i=0;i<4;++i){
    float* rec=state+6+10*i;
    position(rec,tires[i]);
    rec[6]=pivots[i]->GetJointAngle();
    const auto side=tires[i]->GetWorldVector({1,0});
    rec[7]=side.x;rec[8]=side.y;
    rec[9]=float(onRoad[i]);
  }
  state[46]=float(covered);state[47]=float(lap);
}
}

API(geometry) double* geometry(){return vertices;}
API(membership) uint8_t* membership(){return tile;}
API(instruments) float* instruments(){return state;}
API(release) void release(){
  delete world;world=nullptr;
}
API(start) void start(int count,double x,double y,double yaw){
  if(count<1||count>capacity)__builtin_trap();
  release();
  world=new b2World({0,0});
  world->SetContactListener(&listener);
  n=count;covered=0;lap=false;
  memset(tile,0,sizeof tile);memset(onRoad,0,sizeof onRoad);
  for(int i=0;i<n;++i){
    b2BodyDef road;
    road.userData=(void*)(uintptr_t)(16+i);
    auto b=world->CreateBody(&road);
    b2Vec2 v[4];
    for(int j=0;j<4;++j){
      const double* a=vertices+i*8+j*2;
      v[j].Set(float(a[0]),float(a[1]));
    }
    b2PolygonShape poly;
    poly.Set(v,4);
    b2FixtureDef fixture;
    fixture.shape=&poly;fixture.isSensor=true;
    b->CreateFixture(&fixture);
  }

  hull=moving(x,y,yaw,0);
  const int nose[][2]={{-60,130},{60,130},{60,110},{-60,110}};
  const int shaft[][2]={{-15,120},{15,120},{20,20},{-20,20}};
  const int shell[][2]={{25,20},{50,-10},{50,-40},{20,-90},{-20,-90},{-50,-40},{-50,-10},{-25,20}};
  const int tail[][2]={{-50,-120},{50,-120},{50,-90},{-50,-90}};
  plate(hull,nose,4);plate(hull,shaft,4);plate(hull,shell,8);plate(hull,tail,4);
  const int tread[][2]={{-14,27},{14,27},{14,-27},{-14,-27}};
  for(int i=0;i<4;++i){
    double dx=.02*(i%2?55:-55),dy=.02*(i<2?80:-82);
    auto wheel=tires[i]=moving(x+dx,y+dy,yaw,i+1);
    plate(wheel,tread,4,true);
    b2RevoluteJointDef j;
    j.bodyA=hull;j.bodyB=wheel;
    j.localAnchorA.Set(float(dx),float(dy));j.localAnchorB.SetZero();
    j.enableMotor=true;j.enableLimit=true;
    j.lowerAngle=-.4f;j.upperAngle=.4f;
    j.maxMotorTorque=64.8f;j.motorSpeed=0;
    pivots[i]=static_cast<b2RevoluteJoint*>(world->CreateJoint(&j));
  }
  read();
}
API(motor) void motor(int i,float speed,float x,float y){
  if(unsigned(i)>=4)__builtin_trap();
  pivots[i]->SetMotorSpeed(speed);
  tires[i]->ApplyForceToCenter({x,y},true);
}
API(advance) void advance(){
  world->Step(.02f,180,60);
  read();
}
