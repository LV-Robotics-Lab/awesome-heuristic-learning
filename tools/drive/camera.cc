// Sparse green-channel camera for Gymnasium CarRacing-v3.
// Independent implementation of the sampled pixel math, see NOTICE.md.
// Only pixels that can contribute to o[65:10:-3, ::2, 1] are needed.
// Live pose and geometry determine every bin. No camera frame is stored.
#include <cmath>
#include <cstdint>
#include <cstring>
#include <algorithm>
#define API(k) extern "C" __attribute__((export_name(#k)))

namespace {
constexpr int W=1000,H=800,N=96,Rows=19,Cols=48;
constexpr double edge=2000./6,cell=edge/20;
double mesh[600][17];
uint8_t status[600],plane[H][W],green[Rows][Cols];
bool live[H];
struct P {int x,y;};
double cosine,sine,scale,u,v;

P project(double x,double y){
  return {int((cosine*x-sine*y)*scale+u),int((sine*x+cosine*y)*scale+v)};
}
unsigned outside(P a){
  return (a.x<0)|((a.x>=W)<<1)|((a.y<0)<<2)|((a.y>=H)<<3);
}
bool clip(P& a,P& b){
  for(int cut=0;cut<6;++cut){
    unsigned m=outside(a),n=outside(b);
    if(!(m|n))return true;
    if(m&n)return false;
    if(!m){std::swap(a,b);m=n;}
    const float rise=float(b.y-a.y)/float(b.x-a.x);
    if(m&3){
      const int x=(m&1)?0:W-1;
      a.y+=int((x-a.x)*rise);a.x=x;
    }else{
      const int y=(m&4)?0:H-1;
      if(a.x!=b.x)a.x+=int((y-a.y)/rise);
      a.y=y;
    }
  }
  return false;
}
void blend(int x,int y,int ink,int fraction){
  if(unsigned(x)>=W||unsigned(y)>=H||!live[y]||!fraction)return;
  uint8_t& pixel=plane[y][x];
  const int alpha=(fraction*255)>>8;
  pixel+=((ink-pixel)*alpha)>>8;
}
void run(int y,int lo,int hi,int ink){
  if(lo>hi)std::swap(lo,hi);
  lo=std::max(0,lo);hi=std::min(W-1,hi);
  if(hi>=lo)std::memset(plane[y]+lo,ink,hi+1-lo);
}

// Wu coverage is evaluated from distance rather than a mutable error term.
// Clip in sample coordinates, preserving the direction of each first vertex.
void outline(P a,P b,int ink){
  if(!clip(a,b))return;
  if(a.y==b.y){run(a.y,a.x,b.x,ink);return;}
  plane[a.y][a.x]=uint8_t(ink);
  if(a.y>b.y)std::swap(a,b);
  if(a.x==b.x){
    for(int y=a.y;y<=b.y;++y)plane[y][a.x]=uint8_t(ink);
    return;
  }
  const int dir=b.x>a.x?1:-1;
  const int dx=std::abs(b.x-a.x),dy=b.y-a.y;
  const bool steep=dx<dy;
  const int length=steep?dy:dx;
  const int stride=65536*(steep?dx:dy)/length;
  for(int t=1;t<length;++t){
    int step=t*stride,part=(step>>8)&255;
    int x=a.x+dir*(steep?step>>16:t),y=a.y+(steep?t:step>>16);
    blend(x,y,ink,255-part);
    blend(x+(steep?dir:0),y+(steep?0:1),ink,part);
  }
}
void quad(const double* corners,int ink){
  P p[4];
  int l=W,r=0,b=H,t=0;
  for(int i=0;i<4;i++){
    P a=project(corners[2*i],corners[2*i+1]);
    l=std::min(l,a.x);r=std::max(r,a.x);
    b=std::min(b,a.y);t=std::max(t,a.y);
    p[i]=a;
  }
  if(l>=W||r<0||t<240||b>720)return;
  for(int i=0;i<4;++i)outline(p[i],p[(i+1)&3],ink);
  for(int y=std::max(b,240);y<=std::min(t,720);++y){
    if(!live[y])continue;
    int hits[4],count=0;
    for(int i=0;i<4;++i){
      P low=p[i],high=p[(i+1)&3];
      if(low.y>high.y)std::swap(low,high);
      if(low.y==high.y||y<low.y||y>high.y||(y==high.y&&y!=t))continue;
      const int q=65536*(y-low.y)/(high.y-low.y);
      const int x=65536*low.x+q*(high.x-low.x);
      int j=count++;
      while(j&&hits[j-1]>x){hits[j]=hits[j-1];--j;}
      hits[j]=x;
    }
    for(int j=1;j<count;j+=2)run(y,(hits[j-1]+32769)>>16,(hits[j]+32767)>>16,ink);
  }
}
void scene(int n){
  const double field[]={edge,edge, edge,-edge, -edge,-edge, -edge,edge};
  quad(field,204);
  for(int x=-20;x<20;x+=2)for(int y=-20;y<20;y+=2){
    double a=x*cell,b=y*cell;
    double patch[]={a+cell,b, a,b, a,b+cell, a+cell,b+cell};
    quad(patch,230);
  }
  for(int i=0;i<n;++i){
    int grassless=(status[i]&2)?102:102+int((i%3)*2.55);
    quad(mesh[i],grassless);
    if(mesh[i][8])quad(mesh[i]+9,i%2?0:255);
  }
}

// Integer area resampling. Compute exactly the source support of each
// requested output sample. Floor each end contribution separately, first
// horizontally, then vertically, as in the SIMD smoothscale profile.
constexpr int unit=1<<14;
struct Bin {
  int start,last,left,right,gain;
  Bin(int k,int length){
    int pitch=unit*length/N;
    start=(pitch*k)/unit;last=(pitch*(k+1))/unit;
    left=unit-pitch*k%unit;right=pitch*(k+1)%unit;
    gain=(1<<30)/pitch;
  }
  int horizontal(const uint8_t* src)const{
    int sum=((src[start]*left)>>14)+((src[last]*right)>>14);
    for(int i=start+1;i<last;++i)sum+=src[i];
    return (sum*gain)>>16;
  }
};
void scaleDown(){
  for(int i=0;i<Rows;++i){
    const Bin y(65-3*i,H);
    for(int j=0;j<Cols;++j){
      const Bin x(2*j,W);
      const int top=(x.horizontal(plane[H-1-y.start])*y.left)>>14;
      const int bottom=(x.horizontal(plane[H-1-y.last])*y.right)>>14;
      int sum=top+bottom;
      for(int k=y.start+1;k<y.last;++k)sum+=x.horizontal(plane[H-1-k]);
      green[i][j]=uint8_t(sum*y.gain>>16);
    }
  }
}
}
API(labels) uint8_t* labels(){return status;}
API(samples) uint8_t* samples(){return &green[0][0];}
API(polygons) double* polygons(){return &mesh[0][0];}
API(capture) void capture(int n,double x,double y,double angle,double zoom){
  if(unsigned(n)>600)__builtin_trap();
  cosine=std::cos(-angle);sine=std::sin(-angle);scale=zoom;
  u=W*.5+(cosine*(-x*scale)-sine*(-y*scale));
  v=H*.25+(sine*(-x*scale)+cosine*(-y*scale));
  for(int i=0;i<Rows;++i){
    Bin bin(65-i*3,H);
    for(int k=bin.start;k<=bin.last;k++){
      live[H-1-k]=true;
      std::memset(plane[H-1-k],0,W);
    }
  }
  scene(n);
  scaleDown();
}
