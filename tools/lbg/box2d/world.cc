// Single-world bridge for the public Gymnasium control benchmarks.
// The WASM module receives only terrain, launch forces and live motor inputs.
#include <Box2D/Box2D.h>
#define API(k) extern "C" __attribute__((export_name(#k)))

namespace {
b2World* world=nullptr;
b2Body* ridges[199];
b2Body* body[5];                 // torso first, then the moving links
b2RevoluteJoint* hinge[4];
bool walking,down,touch[2];
float ground[200],readings[64];

struct Contacts final: b2ContactListener {
  void update(b2Contact* contact,bool begin){
    b2Body* a=contact->GetFixtureA()->GetBody();
    b2Body* b=contact->GetFixtureB()->GetBody();
    if(begin && (a==body[0] || b==body[0])) down=true;
    for(int i=0;i<2;i++){
      auto foot=body[(i+1)*(walking?2:1)];
      if(a==foot || b==foot) touch[i]=begin;
    }
  }
  void BeginContact(b2Contact* c) override {update(c,true);}
  void EndContact(b2Contact* c) override {update(c,false);}
} contacts;

struct Range final: b2RayCastCallback {
  float result=1;
  float ReportFixture(b2Fixture* f,const b2Vec2&,const b2Vec2&,float fraction) override {
    if(!(f->GetFilterData().categoryBits&1))return -1;
    result=fraction;
    return result;
  }
};

void surface(b2Body* b,float x1,float y1,float x2,float y2,float friction){
  b2EdgeShape edge;
  edge.Set({x1,y1},{x2,y2});
  b2FixtureDef f;
  f.shape=&edge;
  f.friction=friction;
  b->CreateFixture(&f);
}
b2Body* fixed(){
  b2BodyDef def;
  return world->CreateBody(&def);
}

void link(int id,double x,double y,double a,const b2PolygonShape& shape){
  b2BodyDef def;
  def.type=b2_dynamicBody;
  def.position.Set(float(x),float(y));
  def.angle=float(a);
  body[id]=world->CreateBody(&def);
  b2FixtureDef f;
  f.shape=&shape;
  f.density=id?1:5;
  f.friction=id?.2f:.1f;
  f.filter.categoryBits=(id||walking)?32:16;
  f.filter.maskBits=1;
  body[id]->CreateFixture(&f);
}

void joint(int id,int first,int second,b2Vec2 a,b2Vec2 b,
           float torque,float speed,float lower,float upper){
  b2RevoluteJointDef def;
  def.bodyA=body[first];
  def.bodyB=body[second];
  // Match the implicit referenceAngle in the Python revoluteJointDef wrapper.
  def.referenceAngle=body[second]->GetAngle()-body[first]->GetAngle();
  def.localAnchorA=a;
  def.localAnchorB=b;
  def.enableMotor=def.enableLimit=true;
  def.maxMotorTorque=torque;
  def.motorSpeed=speed;
  def.lowerAngle=lower;def.upperAngle=upper;
  hinge[id]=static_cast<b2RevoluteJoint*>(world->CreateJoint(&def));
}

void lander(float fx,float fy){
  auto moon=fixed();
  surface(moon,0,0,20,0,.2f);
  for(int i=0;i<10;i++)surface(moon,2*i,ground[i],2*i+2,ground[i+1],.1f);
  b2Vec2 v[]={{-14/30.f,17/30.f},{-17/30.f,0},{-17/30.f,-10/30.f},
              {17/30.f,-10/30.f},{17/30.f,0},{14/30.f,17/30.f}};
  b2PolygonShape hull;
  hull.Set(v,6);
  link(0,10,400./30,0,hull);
  body[0]->ApplyForceToCenter({fx,fy},true);
  b2PolygonShape leg;
  leg.SetAsBox(2/30.f,8/30.f);
  for(int i=0;i<2;i++){
    int sign=2*i-1;
    link(i+1,10-sign*20./30,400./30,sign*.05,leg);
    joint(i,0,i+1,{0,0},{sign*20/30.f,18/30.f},40,.3f*sign,
          i?-.9f:.4f,i?-.4f:.9f);
  }
}

void walker(float fx){
  for(int i=0;i<199;i++){
    ridges[i]=fixed();
    surface(ridges[i],float(i*(14./30)),ground[i],float((i+1)*(14./30)),ground[i+1],2.5f);
  }
  b2Vec2 v[]={{-1,9/30.f},{6/30.f,9/30.f},{34/30.f,1/30.f},{34/30.f,-8/30.f},{-1,-8/30.f}};
  b2PolygonShape hull;
  hull.Set(v,5);
  constexpr double x=14./30*10,y=400./30/4+2*34./30;
  link(0,x,y,0,hull);
  body[0]->ApplyForceToCenter({fx,0},true);
  b2PolygonShape upper,lower;
  upper.SetAsBox(4/30.f,17/30.f);
  lower.SetAsBox(float(.8*4/30),17/30.f);
  for(int i=0;i<2;i++){
    int j=i*2,sign=2*i-1;
    link(j+1,x,y-17./30+8./30,sign*.05,upper);
    joint(j,0,j+1,{0,-8/30.f},{0,17/30.f},80,sign,-.8f,1.1f);
    link(j+2,x,y-51./30+8./30,sign*.05,lower);
    joint(j+1,j+1,j+2,{0,-17/30.f},{0,17/30.f},80,1,-1.6f,-.1f);
  }
}
} // namespace

// BipedalWalker reuses one world across seeds. Sorting overlapping pairs
// by proxy ID makes the order of *free* slots in an otherwise empty tree
// significant. Preserve this allocator order for random access to a seed.
// No positions, contacts, actions or outcomes are stored here.
static constexpr int used=407; // 199 edges + 5 links, 203 internal nodes
static uint16 slots[used];
struct ResetOrder {
  static b2DynamicTree& tree(){
    return const_cast<b2BroadPhase&>(world->GetContactManager().m_broadPhase).m_tree;
  }
  static void read(){
    auto& t=tree();
    if(t.m_nodeCount || t.m_nodeCapacity!=512)__builtin_trap();
    int k=t.m_freeList;
    for(auto& v:slots){
      if(k<0||k>=used)__builtin_trap();
      v=k;
      k=t.m_nodes[k].next;
    }
    for(int i=used;i<512;i++){
      if(k!=i)__builtin_trap();
      k=t.m_nodes[k].next;
    }
  }
  static void restore(){
    auto& t=tree();
    if(t.m_nodeCount)__builtin_trap();
    bool seen[used]={};
    for(auto v:slots){
      if(v>=used||seen[v])__builtin_trap();
      seen[v]=true;
    }
    b2Free(t.m_nodes);
    t.m_nodeCapacity=512;
    t.m_nodes=static_cast<b2TreeNode*>(b2Alloc(512*sizeof(b2TreeNode)));
    t.m_freeList=slots[0];
    for(int i=0;i<512;i++){
      auto& node=t.m_nodes[i<used?slots[i]:i];
      node.height=-1;
      node.next=i+1<used?slots[i+1]:(i==511?b2_nullNode:i+1);
    }
  }
};

API(slotsPtr) uint16* slotsPtr(){return slots;}
API(terrain) float* terrain(){return ground;}
API(dispose) void dispose(){delete world;world=nullptr;}
API(recycle) void recycle(){
  if(!world || !walking)__builtin_trap();
  world->SetContactListener(nullptr);
  for(int k=198;k>=0;k--)world->DestroyBody(ridges[k]);
  for(auto b:body)world->DestroyBody(b);
  ResetOrder::read();
}
API(start) void start(int mode,float fx,float fy){
  if(mode!=3)dispose();
  walking=mode!=0;
  down=touch[0]=touch[1]=false;
  if(!world)world=new b2World({0,-10});
  if(mode==2)ResetOrder::restore();
  world->SetContactListener(&contacts);
  if(walking)walker(fx);else lander(fx,fy);
}
API(thrust) void thrust(float ix,float iy,float x,float y){
  body[0]->ApplyLinearImpulse({ix,iy},{x,y},true);
}
API(motor) void motor(int k,float speed,float force){
  hinge[k]->SetMotorSpeed(speed);
  hinge[k]->SetMaxMotorTorque(force);
}
API(advance) float* advance(){
  world->Step(.02f,180,60);
  auto out=readings;
  for(int i=0;i<(walking?5:3);i++){
    const auto p=body[i]->GetPosition();
    *out++=p.x; *out++=p.y; *out++=body[i]->GetAngle();
  }
  const auto speed=body[0]->GetLinearVelocity();
  *out++=speed.x;*out++=speed.y;*out++=body[0]->GetAngularVelocity();
  *out++=touch[0];*out++=touch[1];
  *out++=down;*out++=body[0]->IsAwake();
  if(walking)for(auto j:hinge){*out++=j->GetJointAngle();*out++=j->GetJointSpeed();}
  return readings;
}
API(ray) float ray(float x,float y){
  Range hit;
  world->RayCast(&hit,body[0]->GetPosition(),{x,y});
  return hit.result;
}
