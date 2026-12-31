// Deterministic two-camera rasterizer for SO-101. Receives only the active
// MuJoCo visualization scene, including per-vertex normals, colors and lights.
// Uses perspective-correct interpolation and four coverage samples per pixel.
// Adapted from the gallery's tools/hl15mw/raster.c for this light rig.
#include <stdint.h>
#include <math.h>
#include <string.h>

enum { W=1600, H=900, S=2304, N=812000, F=415000 };
typedef struct {float x,y,z;} Vec;
typedef struct {Vec p,n;} Vertex;
typedef struct {float x,y,z;} Point;
typedef struct {Point screen, light; Vec base,lit; float z;} Projected;
typedef struct {Vec pos,up,fwd; float focal,near,shadow_scale; Vec lamp,dir; float ambient,head,sun,bias,texture;} View;
typedef struct {
  Vec pos; float mat[9]; Vec rgb;
} Shape;
typedef struct {unsigned a,b,c;} Tri;
static Vertex mesh[N];
static Tri face[F];
static Projected out[N];
static View eye;
static Shape shape;
static float shadow[S*S];
static float depth[4*W*H];
static uint32_t color[4*W*H];
static unsigned char output[3*W*H];
static Vec right,lx,ly,lz;
static float sx,sy;
#define EXPOSE(fn) __attribute__((export_name(#fn)))
EXPOSE(buffer) void *buffer(int id) {
  switch(id){
    case 0:return mesh;case 1:return face;case 2:return &eye;
    case 3:return &shape;case 5:return output;
    default:return 0;
  }
}
static inline float dot(Vec a, Vec b){return a.x*b.x + a.y*b.y + a.z*b.z;}
static inline Vec cross(Vec a, Vec b){return (Vec){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline Vec sub(Vec a, Vec b){return (Vec){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline Vec mul(Vec a, float s){return (Vec){a.x*s,a.y*s,a.z*s};}
static inline Vec add(Vec a, Vec b){return (Vec){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline Vec unit(Vec a){return mul(a,1.f/sqrtf(fmaxf(dot(a,a),1e-18f)));}
static inline Vec rotate(Vec a){
  float *m=shape.mat;
  return (Vec){m[0]*a.x+m[1]*a.y+m[2]*a.z,m[3]*a.x+m[4]*a.y+m[5]*a.z,m[6]*a.x+m[7]*a.y+m[8]*a.z};
}
static inline int lo(float a,float b,float c){return (int)fmaxf(0,floorf(fminf(a,fminf(b,c))));}
static inline int hi(float a,float b,float c,int n){return (int)fminf(n-1,floorf(fmaxf(a,fmaxf(b,c))));}
static inline float cross2(float x,float y,float u,float v){return x*v-y*u;}
static inline float clip(float c){return fminf(fmaxf(c,0),1);}
static inline unsigned quant(float c){return (unsigned)nearbyintf(clip(c)*255.f);}

EXPOSE(begin) void begin(void) {
  memset(shadow,0,sizeof(shadow));
  memset(depth,0,sizeof(depth));
  memset(color,0,sizeof(color));
  right=unit(cross(eye.fwd,eye.up));
  lz=eye.dir;
  ly=unit(cross(lz,(Vec){-1,0,0}));
  lx=unit(cross(lz,ly));
  // Integer crop of the directional shadow atlas. It includes the projected
  // table and its casters. Preserve the texel coordinates of the full atlas.
  Vec centre=sub((Vec){.2f,0,.12f},eye.lamp);
  sx=S/2-roundf(dot(centre,lx)*eye.shadow_scale);
  sy=S/2-roundf(dot(centre,ly)*eye.shadow_scale);
}
static inline void setup(int j) {
  Vertex a=mesh[j];
  Projected *t=&out[j];
  Vec p=add(shape.pos,rotate(a.p)),n=unit(rotate(a.n));
  Vec ray=sub(p,eye.pos),q=sub(p,eye.lamp);
  float z=dot(ray,eye.fwd),inv=1.f/fmaxf(z,eye.near);
  t->z=z;
  t->screen=(Point){W*.5f+eye.focal*dot(ray,right)*inv,H*.5f-eye.focal*dot(ray,eye.up)*inv,inv};
  t->light=(Point){sx+eye.shadow_scale*dot(q,lx),sy+eye.shadow_scale*dot(q,ly),5.f-dot(q,lz)};
  t->base=mul(shape.rgb,eye.ambient+eye.head*fmaxf(0,-dot(n,eye.fwd)));
  t->lit=mul(shape.rgb,eye.sun*fmaxf(0,-dot(n,lz)));
}

static void cast(Point a,Point b,Point c){
  float dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y;
  float d=cross2(dx,dy,ex,ey);
  if(fabsf(d)<1e-7f)return;
  float inv=1.f/d;
  float dz=b.z-a.z,ez=c.z-a.z;
  float slope=fmaxf(fabsf(dz*ey-ez*dy),fabsf(dx*ez-ex*dz))*fabsf(inv);
  float bias=16.f*slope+eye.bias;
  int x0=lo(a.x,b.x,c.x),x1=hi(a.x,b.x,c.x,S),y0=lo(a.y,b.y,c.y),y1=hi(a.y,b.y,c.y,S);
  for(int y=y0;y<=y1;y++){
    float vy=y+.5f-a.y;
    for(int x=x0;x<=x1;x++){
      float vx=x+.5f-a.x;
      float u=cross2(vx,vy,ex,ey)*inv,v=cross2(dx,dy,vx,vy)*inv;
      if(u>=0&&v>=0&&u+v<=1){
        float z=a.z+u*dz+v*ez-bias;
        shadow[y*S+x]=fmaxf(shadow[y*S+x],z);
      }
    }
  }
}

static inline float lerp(float a,float b,float t){return a+t*(b-a);}
static inline float visibility(float x,float y,float z){
  x=x+(x-sx)*eye.texture-.5f;y=y+(y-sy)*eye.texture-.5f;
  int ix=(int)x,iy=(int)y;
  if(ix<0||iy<0||ix>=S-1||iy>=S-1)return 1;
  const float *s=shadow+S*iy+ix;
  return lerp(lerp(s[0]<=z,s[1]<=z,x-ix),lerp(s[S]<=z,s[S+1]<=z,x-ix),y-iy);
}

static inline unsigned channel(float a,float b){
  unsigned v=quant(a)+quant(b);
  return v<255?v:255;
}
static inline uint32_t light(Projected a,Projected b,Projected c,float x,float y,float z){
  float p=a.screen.z*x,q=b.screen.z*y,r=c.screen.z*z,inv=1.f/(p+q+r);
  q*=inv;r*=inv;
#define WEIGHT(k) (a.k+q*(b.k-a.k)+r*(c.k-a.k))
  float f=visibility(WEIGHT(light.x),WEIGHT(light.y),WEIGHT(light.z));
#define LIGHT(k) channel(WEIGHT(base.k),f*WEIGHT(lit.k))
  return LIGHT(x) | (LIGHT(y)<<8) | (LIGHT(z)<<16);
#undef LIGHT
#undef WEIGHT
}
static void draw(Projected a,Projected b,Projected c){
  Point A=a.screen,B=b.screen,C=c.screen;
  float dx=B.x-A.x,dy=B.y-A.y,ex=C.x-A.x,ey=C.y-A.y;
  float d=cross2(dx,dy,ex,ey);
  if(d>=-1e-7f)return;
  float inv=1.f/d;
  int x0=lo(A.x,B.x,C.x),x1=hi(A.x,B.x,C.x,W),y0=lo(A.y,B.y,C.y),y1=hi(A.y,B.y,C.y,H);
  const float sx4[4]={.375f,.875f,.125f,.625f},sy4[4]={.875f,.625f,.375f,.125f};
  for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
    int start=(y*W+x)*4;
    uint32_t rgb=0;
    for(int k=0;k<4;k++){
      float vx=x+sx4[k]-A.x,vy=y+sy4[k]-A.y;
      float u=cross2(vx,vy,ex,ey)*inv,v=cross2(dx,dy,vx,vy)*inv,w=1-u-v;
      if(u<0||v<0||w<0)continue;
      float z=A.z*w+B.z*u+C.z*v;
      if(z<=depth[start+k])continue;
      if(!rgb){
        float mx=x+.5f-A.x,my=y+.5f-A.y;
        float U=cross2(mx,my,ex,ey)*inv,V=cross2(dx,dy,mx,my)*inv;
        rgb=light(a,b,c,1-U-V,U,V)|0x1000000;
      }
      color[start+k]=rgb;depth[start+k]=z;
    }
  }
}

// Intersections with the camera near plane, including the wrist housing.
static inline Projected cut(Projected a,Projected b){
  float u=(eye.near-a.z)/(b.z-a.z);
  float t=1.f/eye.near;
  Projected v;
  v.z=eye.near;
  v.screen=(Point){W*.5f+t*lerp((a.screen.x-W*.5f)/a.screen.z,(b.screen.x-W*.5f)/b.screen.z,u),
                    H*.5f+t*lerp((a.screen.y-H*.5f)/a.screen.z,(b.screen.y-H*.5f)/b.screen.z,u),t};
  v.base=add(a.base,mul(sub(b.base,a.base),u));
  v.lit=add(a.lit,mul(sub(b.lit,a.lit),u));
  v.light=(Point){lerp(a.light.x,b.light.x,u),lerp(a.light.y,b.light.y,u),lerp(a.light.z,b.light.z,u)};
  return v;
}
static void clipdraw(Tri t){
  Projected input[3]={out[t.a],out[t.b],out[t.c]},polygon[4];
  int n=0;
  for(int i=0;i<3;i++){
    Projected a=input[i],b=input[(i+1)%3];
    if(a.z>=eye.near)polygon[n++]=a;
    if((a.z<eye.near)!=(b.z<eye.near))polygon[n++]=cut(a,b);
  }
  for(int i=2;i<n;i++)draw(polygon[0],polygon[i-1],polygon[i]);
}

EXPOSE(project) void project(int start,int end,int from,int to){
  for(int i=start;i<end;i++)setup(i);
  for(int i=from;i<to;i++){
    Tri t=face[i];cast(out[t.a].light,out[t.b].light,out[t.c].light);
  }
}

EXPOSE(render) void render(int triangles){
  for(int i=0;i<triangles;i++){
    Tri t=face[i];
    float a=out[t.a].z,b=out[t.b].z,c=out[t.c].z;
    if(a>=eye.near&&b>=eye.near&&c>=eye.near)draw(out[t.a],out[t.b],out[t.c]);
    else if(a>=eye.near||b>=eye.near||c>=eye.near)clipdraw(t);
  }
}
EXPOSE(resolve) void resolve(void){
  for(int i=0;i<W*H;i++)for(int j=0;j<3;j++){
    int s=2;
    for(int k=0;k<4;k++)s+=(color[4*i+k]>>(8*j))&255;
    output[3*i+j]=(unsigned char)(s>>2);
  }
}
