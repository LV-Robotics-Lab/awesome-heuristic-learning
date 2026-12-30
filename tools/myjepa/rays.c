// Independent scalar camera kernel for the MyJEPA observation protocol.
// Input arrays store SI coordinates and linear sensor RGB in 0..255.
#include <stdint.h>
#include <math.h>
#define EXPOSE(x) __attribute__((export_name(#x)))
typedef struct {float x,y,z;} Vec;
typedef struct {Vec pos,axis[3],radii,pigment;float type,edge,finish;} Part;
typedef struct {Vec origin,right,up,fwd;float tanFov;} Camera;
enum { MAX_PARTS=96, W=2048, H=1152, U=192, V=144 };
static Part parts[MAX_PARTS];
static Camera wrist;
static unsigned char photo[3*W*H],unfiltered[3*U*V];
static float depth[W*H];
static int count;
EXPOSE(rows) Part* rows(void){return parts;}
EXPOSE(eye) Camera* eye(void){return &wrist;}
EXPOSE(output) unsigned char* output(void){return photo;}

static inline Vec add(Vec a,Vec b){return (Vec){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline Vec sub(Vec a,Vec b){return (Vec){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline Vec mul(Vec a,float f){return (Vec){a.x*f,a.y*f,a.z*f};}
static inline Vec scale(Vec a,Vec b){return (Vec){a.x*b.x,a.y*b.y,a.z*b.z};}
static inline Vec reciprocal(Vec v){return (Vec){1.f/(v.x+1.e-25f),1.f/(v.y+1.e-25f),1.f/(v.z+1.e-25f)};}
// clang on arm64 contracts this dot product into two fused operations.
// Use double intermediates to avoid rounding each product separately on wasm.
static inline float plusProduct(float a,float b,float c){return (float)((double)a*b+c);}
static inline float dot(Vec a,Vec b){return plusProduct(a.z,b.z,plusProduct(a.x,b.x,a.y*b.y));}
static inline float low(float a,float b){return a<b?a:b;}
static inline float high(float a,float b){return a>b?a:b;}
static inline float clamp(float x,float l,float h){return low(h,high(l,x));}
static inline Vec unit(Vec a){return mul(a,1.f/sqrtf(high(1.e-20f,dot(a,a))));}
static inline Vec local(const Part*p,Vec v){return (Vec){dot(p->axis[0],v),dot(p->axis[1],v),dot(p->axis[2],v)};}
static inline Vec world(const Part*p,Vec v){
  return add(add(mul(p->axis[0],v.x),mul(p->axis[1],v.y)),mul(p->axis[2],v.z));
}
static inline unsigned char byte(float x){return (unsigned char)clamp(x,0,255);}
static inline float sq(float x){return x*x;}

// Return the nearest positive entry along a ray. Geometry is in its own
// frame. Closed cylinders add a slab test to the radial quadratic.
static float enter(const Part* p, Vec origin, Vec dir){
  Vec x=local(p,sub(origin,p->pos)),d=local(p,dir),s=p->radii;
  float near,far;
  if(p->type==0){
    Vec inv=reciprocal(d);
    Vec h=scale(sub(s,x),inv),l=scale(sub(mul(s,-1),x),inv);
    near=high(low(l.x,h.x),high(low(l.y,h.y),low(l.z,h.z)));
    far=low(high(l.x,h.x),low(high(l.y,h.y),high(l.z,h.z)));
  }else{
    Vec inv=reciprocal(s);
    x=scale(x,inv);d=scale(d,inv);
    float lower=0,upper=1e6f;
    if(p->type==1){
      float t1=(-1-x.z)/(d.z+1.e-25f),t2=(1-x.z)/(d.z+1.e-25f);
      lower=low(t1,t2);upper=high(t1,t2);
      x.z=d.z=0;
    }
    float a=dot(d,d),b=-dot(x,d),det=b*b-a*(dot(x,x)-1);
    if(det<0)return 1e6f;
    float r=sqrtf(det);
    near=high((b-r)/(a+1.e-20f),lower);far=low((b+r)/(a+1.e-20f),upper);
  }
  return near>0&&near<=far?near:1e6f;
}
static Vec normal(const Part*p, Vec at,float edge){
  Vec q=local(p,sub(at,p->pos)),r=p->radii;
  if(p->type==0){
    q.x-=clamp(q.x,edge-r.x,r.x-edge);
    q.y-=clamp(q.y,edge-r.y,r.y-edge);
    q.z-=clamp(q.z,edge-r.z,r.z-edge);
  }else if(p->type==1){
    float f=high(0,1-(r.x-edge)/high(1.e-8f,sqrtf(q.x*q.x+q.y*q.y)));
    q.x*=f;q.y*=f;q.z-=clamp(q.z,edge-r.z,r.z-edge);
  }else{
    Vec inv=reciprocal(r);q=scale(scale(q,inv),inv);
  }
  return world(p,unit(q));
}
static inline int next8(uint32_t* s){*s=1664525u*(*s)+1013904223u;return *s>>24;}
static inline void expose(int i,const Part* p,float gain,uint32_t* s){
  unsigned char *dst=photo+3*i;
  dst[0]=byte((int)(p->pigment.x*gain)+next8(s)%5-2);
  dst[1]=byte((int)(p->pigment.y*gain)+next8(s)%5-2);
  dst[2]=byte((int)(p->pigment.z*gain)+next8(s)%5-2);
}
// The table fills the field of view. Keep primitive order to advance the
// original sensor's noise generator on each visible depth replacement.
EXPOSE(top) void top(int n,uint32_t seed){
  if(n<1||n>MAX_PARTS)return;
  const Vec source={0,-.055f,.71f};
  float gain=.96f+next8(&seed)*.08f/255;
  for(int k=0;k<W*H;k++){depth[k]=source.z;expose(k,parts,gain,&seed);}
  for(int i=1;i<n;i++){
    const Part*p=parts+i;
    int left=W,right=0,topEdge=H,bottom=0;
    for(int corner=0;corner<8;corner++){
      Vec extent=scale(p->radii,(Vec){corner&1?1:-1,corner&2?1:-1,corner&4?1:-1});
      Vec v=sub(add(p->pos,world(p,extent)),source);
      if(v.z>=0){left=topEdge=0;right=W;bottom=H;break;}
      float focus=-1500/v.z;
      int x=W/2+v.x*focus,y=H/2-v.y*focus;
      if(x-1<left)left=x-1;
      if(x+2>right)right=x+2;
      if(y-1<topEdge)topEdge=y-1;
      if(y+2>bottom)bottom=y+2;
    }
    if(left<0)left=0;
    if(right>W)right=W;
    if(topEdge<0)topEdge=0;
    if(bottom>H)bottom=H;
    for(int y=topEdge;y<bottom;y++)for(int x=left;x<right;x++){
      Vec ray={(x+.5f-W/2)/1500,(H/2-y-.5f)/1500,-1};
      float distance=enter(p,source,ray);
      int k=y*W+x;
      if(distance>=depth[k])continue;
      depth[k]=distance;
      float up=normal(p,add(source,mul(ray,distance)),1.e-5f).z;
      expose(k,p,gain*(.46f+.54f*high(up,0)),&seed);
    }
  }
}
// Full wrist RGB. A short primitive list permits direct visibility tests.
// The viewing ray and light position use the same one-sample jitter as
// the original sensor. The kernel uses separate geometry and output storage.
// Order shadow-ray candidates from the high half of the longest scene
// axis first. A shadow edge uses the first blocker distance for falloff.
static int order[MAX_PARTS], block[MAX_PARTS],pos;
void partition_indices(int*,int,const float*);
static inline float coordinate(Vec v,int axis){return axis==0?v.x:axis==1?v.y:v.z;}
static void arrange(int first,int last){
  if(last-first<=2){
    while(first<last)block[pos++]=order[first++];
    return;
  }
  float span[3];
  for(int axis=0;axis<3;axis++){
    float start=1.e5f,end=-start;
    for(int i=first;i<last;i++){
      Part* p=&parts[order[i]];
      float c=coordinate(p->pos,axis);
      float r=0;
      for(int k=0;k<3;k++)r+=fabsf(coordinate(p->axis[k],axis))*coordinate(p->radii,k);
      start=low(start,c-r);end=high(end,c+r);
    }
    span[axis]=end-start;
  }
  int dim=span[0]>span[1]?0:1;
  if(span[2]>span[dim])dim=2;
  float coordinates[MAX_PARTS];
  for(int i=first;i<last;i++)coordinates[order[i]]=coordinate(parts[order[i]].pos,dim);
  partition_indices(order+first,last-first,coordinates);
  int cut=first+(last-first)/2;
  arrange(cut,last);
  arrange(first,cut);
}
static int closest(Vec origin,Vec ray,float* limit,int any){
  int hit=-1;
  for(int j=0;j<count;j++){
    const int i=block[j];
    float t=enter(parts+i,origin,ray);
    if(t<=1e-5f||t>=*limit)continue;
    *limit=t;hit=i;
    if(any)break;
  }
  return hit;
}
static Vec illuminate(Vec ray,float a,float b){
  float t=5;
  int id=closest(wrist.origin,ray,&t,0);
  if(id<0)return (Vec){130,132,128};
  const Part *p=parts+id;
  Vec x=add(wrist.origin,mul(ray,t));
  Vec n=normal(p,x,p->edge);
  Vec lamp={-.28f+.98f*(b-.5f),-.28f+.89f*(a-.5f),1.48f};
  Vec l=unit(sub(lamp,x)),reflection=sub(ray,mul(n,2*dot(ray,n)));
  float nl=high(dot(n,l),0);
  float strip=reflection.x*.72f-reflection.y*.53f+reflection.z*.446f;
  float band=sq(sq(sq(strip)));
  float extra=p->finish*.58f*band*band;
  float intensity=.67f+.102f*n.z-.035f*n.y;
  float shadow=1.6f;
  if(nl>0){
    if(closest(add(x,mul(n,.00006f)),l,&shadow,1)>=0)intensity-=.13f*expf(-24*shadow);
    else{
      intensity+=.295f*nl;
      float spec=sq(sq(sq(sq(high(0,dot(n,unit(sub(l,ray))))))));
      extra+=p->finish*(.48f*spec+.82f*spec*spec*spec*spec);
    }
  }
  float rim=1+low(0,dot(n,ray));
  extra+=p->finish*.22f*rim*rim;
  intensity*=1-.105f*(x.x*x.x+x.y*x.y);
  return add(mul(p->pigment,intensity),(Vec){extra,extra,extra});
}
static int diff(int x){return x>=0?x:-x;}
EXPOSE(hand) void hand(int n){
  if(n<1||n>MAX_PARTS)return;
  count=n;
  for(int i=0;i<n;i++)order[i]=i;
  pos=0;arrange(0,n);
  for(uint32_t k=0;k<U*V;k++){
    uint32_t t=747796405u*k+2891336453u;
    t=(t^(t>>((t>>28)+4)))*277803737u;
    float a=(t&65535)/65536.f,b=(t>>16)/65536.f;
    float i=(2*(k%U+a)-U)*wrist.tanFov/V;
    float j=(V-2*(k/U+b))*wrist.tanFov/V;
    Vec ray=add(add(wrist.fwd,mul(wrist.right,i)),mul(wrist.up,j));
    Vec c=illuminate(unit(ray),a,b);
    unsigned char *dest=unfiltered+3*k;
    dest[0]=byte(c.x+.5f);dest[1]=byte(c.y+.5f);dest[2]=byte(c.z+.5f);
  }
  for(int i=0;i<U*V;i++){
    const unsigned char* c=unfiltered+3*i;
    unsigned char* p=photo+3*i;
    if(i%U==0||i%U==U-1||i/U==0||i/U==V-1){p[0]=c[0];p[1]=c[1];p[2]=c[2];continue;}
    int sum[3]={0},weight=0;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      const unsigned char* d=c+3*(x+U*y);
      if(diff(c[0]-d[0])+diff(c[1]-d[1])+diff(c[2]-d[2])>74)continue;
      for(int k=0;k<3;k++)sum[k]+=d[k];
      weight++;
    }
    for(int k=0;k<3;k++)p[k]=(sum[k]+weight/2)/weight;
  }
}
