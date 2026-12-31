// Deterministic camera for the ten Sawyer scenes. No policy or task knowledge.
// Input: projected MuJoCo scene, 3D triangles, normals, materials, wood texture.
// The fixed-function renderer in native EnvPool is the comparison target.
// Differences include rasterization rules, texture filtering and shadow bias.
#include <stdint.h>
#include <math.h>
#include <string.h>

enum { W=384, S=2048, N=104857, F=112000, TEX=512 };
typedef struct {float x,y,z;} Vec;
typedef struct {Vec p,n;} Vertex;
typedef struct {float x,y,z;} Point;
typedef struct {Point screen, light; Vec base,lit; float u,v;} Projected;
typedef struct {Vec dir; float ambient,diffuse,specular,shadow;} Light;
typedef struct {Vec pos,up,fwd; float focal,near,shadow_scale; Light lights[4];} View;
typedef struct {
  Vec pos; float mat[9]; Vec rgb; float emission,specular,gloss,wood;
} Shape;
typedef struct {unsigned a,b,c;} Tri;
static Vertex mesh[N];
static Tri face[F];
static Projected out[N];
static View eye;
static Shape shape;
static float shadow[S*S];
static float depth[4*W*W];
static uint32_t color[4*W*W];
static unsigned char output[3*W*W],wood[TEX*TEX*4];
static Vec right,lx,ly,lz;
static int sx,sy;
#define EXPOSE(fn) __attribute__((export_name(#fn)))
EXPOSE(buffer) void *buffer(int id) {
  switch(id){
    case 0:return mesh;case 1:return face;case 2:return &eye;
    case 3:return &shape;case 4:return wood;case 5:return output;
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
static inline unsigned quant(float c){return (unsigned)(clip(c)*255+.5f);}
static inline Vec cap(Vec v){return (Vec){clip(v.x),clip(v.y),clip(v.z)};}

static int offsets[10];
EXPOSE(texture) void texture(void){
  int n=TEX,offset=0;
  for(int i=1;i<=9;i++){
    offsets[i]=offset+n*n*3;
    for(int y=0;y<n;y+=2)for(int x=0;x<n;x+=2)for(int c=0;c<3;c++){
      const unsigned char *base=wood+offset+3*(y*n+x)+c;
      wood[offsets[i]+3*((y/2)*(n/2)+x/2)+c]=(base[0]+base[3]+base[3*n]+base[3*n+3]+2)>>2;
    }
    n/=2;offset=offsets[i];
  }
}

EXPOSE(begin) void begin(void){
  memset(shadow,0,sizeof(shadow));
  memset(depth,0,sizeof(depth));
  for(int i=0;i<4*W*W;i++)color[i]=0x7a7e7f;
  right=unit(cross(eye.fwd,eye.up));
  lz=eye.lights[2].dir;
  ly=unit(cross(lz,(Vec){-1,0,0}));
  lx=unit(cross(lz,ly));
  // Keep the native directional-light texel pitch, clipping the unused outer
  // border around the working area. Shadow depth is orthographic.
  Vec centre={0,.55f,.20f};
  sx=S/2-(int)roundf(dot(centre,lx)*eye.shadow_scale);
  sy=S/2-(int)roundf(dot(centre,ly)*eye.shadow_scale);
}
static void setup(int j) {
  Vertex a=mesh[j];
  Projected *t=&out[j];
  Vec p=add(shape.pos,rotate(a.p));
  Vec n=unit(rotate(a.n));
  Vec ray=sub(p,eye.pos);
  float z=dot(ray,eye.fwd);
  float inv=1.f/fmaxf(z,eye.near);
  t->screen=(Point){W*.5f+eye.focal*dot(ray,right)*inv,W*.5f-eye.focal*dot(ray,eye.up)*inv,inv};
  t->light=(Point){sx+eye.shadow_scale*dot(p,lx),sy+eye.shadow_scale*dot(p,ly),5.f-dot(p,lz)};
  Vec camera=mul(unit(ray),-1);
  Vec base=mul(shape.rgb,shape.emission),lit={0,0,0};
  for(int k=0;k<4;k++){
    Light g=eye.lights[k];
    float lambert=fmaxf(-dot(n,g.dir),0);
    float h=lambert>0?fmaxf(0,dot(n,unit(sub(camera,g.dir)))):0;
    float spec=h>0?powf(h,shape.gloss)*shape.specular*g.specular:0;
    Vec shade=add(mul(shape.rgb,g.ambient+g.diffuse*lambert),(Vec){spec,spec,spec});
    if(g.shadow)lit=add(lit,shade);
    else base=add(base,shade);
  }
  t->base=cap(base); t->lit=cap(lit);
  if(shape.wood){
    Vec q=a.p;
    if(shape.wood==1)q=(Vec){q.x/.7f,q.y/.4f,q.z/.027f};
    float u,v,ax=fabsf(q.x),ay=fabsf(q.y),az=fabsf(q.z);
    if(az>=ax&&az>=ay){u=(q.z>=0?q.x:-q.x)/az;v=-q.y/az;}
    else if(ay>=ax){u=q.x/ay;v=(q.y>=0?q.z:-q.z)/ay;}
    else {u=(q.x>=0?-q.z:q.z)/ax;v=-q.y/ax;}
    t->u=(u+1)*.5f*TEX-.5f; t->v=(v+1)*.5f*TEX-.5f;
  }
}

static void cast(Point a,Point b,Point c){
  float dx=b.x-a.x,dy=b.y-a.y,ex=c.x-a.x,ey=c.y-a.y;
  float d=cross2(dx,dy,ex,ey);
  if(fabsf(d)<1e-7f)return;
  float inv=1.f/d;
  float dz=b.z-a.z,ez=c.z-a.z;
  float slope=fmaxf(fabsf(dz*ey-ez*dy),fabsf(dx*ez-ex*dz))*fabsf(inv);
  float bias=16.f*slope+.0036f;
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
  x-=.5f;y-=.5f;
  int ix=(int)x,iy=(int)y;
  if(ix<0||iy<0||ix>=S-1||iy>=S-1)return 1;
  const float *s=shadow+S*iy+ix;
  return lerp(lerp(s[0]<=z,s[1]<=z,x-ix),lerp(s[S]<=z,s[S+1]<=z,x-ix),y-iy);
}
static inline float tex(const unsigned char *s,int k,float u,float v){
  return lerp(lerp(s[0],s[3],u),lerp(s[k],s[k+3],u),v)/255.f;
}
static inline Vec fetch(float x,float y,int mip){
  int n=TEX>>mip;
  float u=fminf(n-1.001f,fmaxf(0,(x+.5f)/(1<<mip)-.5f)),v=fminf(n-1.001f,fmaxf(0,(y+.5f)/(1<<mip)-.5f));
  const unsigned char *s=wood+offsets[mip]+3*(n*(int)v+(int)u);
  u-=(int)u;v-=(int)v;
  return (Vec){tex(s,n*3,u,v),tex(s+1,n*3,u,v),tex(s+2,n*3,u,v)};
}
static inline uint32_t light(Projected a,Projected b,Projected c,float x,float y,float z,float lod){
  float p=a.screen.z*x,q=b.screen.z*y,r=c.screen.z*z,inv=1.f/(p+q+r);
  p*=inv;q*=inv;r*=inv;
#define WEIGHT(k) (p*a.k+q*b.k+r*c.k)
  float f=visibility(WEIGHT(light.x),WEIGHT(light.y),WEIGHT(light.z));
  Vec t={1,1,1};
  if(lod>=0){
    float u=WEIGHT(u),v=WEIGHT(v);
    int level=(int)lod;
    float f=lod-level;
    t=add(mul(fetch(u,v,level),1-f),mul(fetch(u,v,level+1),f));
  }
#define LIGHT(k) ((WEIGHT(base.k)+f*WEIGHT(lit.k))*t.k)
  return quant(LIGHT(x)) | (quant(LIGHT(y))<<8) | (quant(LIGHT(z))<<16);
#undef LIGHT
#undef WEIGHT
}
static void draw(Projected a,Projected b,Projected c,int textured){
  Point A=a.screen,B=b.screen,C=c.screen;
  float dx=B.x-A.x,dy=B.y-A.y,ex=C.x-A.x,ey=C.y-A.y;
  float d=cross2(dx,dy,ex,ey);
  if(d>=-1e-7f)return;
  float inv=1.f/d;
  int x0=lo(A.x,B.x,C.x),x1=hi(A.x,B.x,C.x,W),y0=lo(A.y,B.y,C.y),y1=hi(A.y,B.y,C.y,W);
  float lod=-1;
  if(textured){
    float u=b.u-a.u,v=b.v-a.v,s=c.u-a.u,t=c.v-a.v;
    float ux=(u*ey-s*dy)*inv,vx=(v*ey-t*dy)*inv;
    float uy=(s*dx-u*ex)*inv,vy=(t*dx-v*ex)*inv;
    float footprint=fmaxf(ux*ux+vx*vx,uy*uy+vy*vy);
    lod=fminf(7,fmaxf(0,.5f*log2f(footprint)));
  }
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
        rgb=light(a,b,c,1-U-V,U,V,lod)|0x1000000;
      }
      color[start+k]=rgb;depth[start+k]=z;
    }
  }
}
EXPOSE(project) void project(int start,int end,int from,int to){
  for(int i=start;i<end;i++)setup(i);
  for(int i=from;i<to;i++){
    Tri t=face[i];cast(out[t.a].light,out[t.b].light,out[t.c].light);
  }
}
EXPOSE(render) void render(int from,int to,int texture){
  for(int i=from;i<to;i++){
    Tri t=face[i];draw(out[t.a],out[t.b],out[t.c],texture);
  }
}
EXPOSE(resolve) void resolve(void){
  for(int i=0;i<W*W;i++)for(int j=0;j<3;j++){
    int s=2;
    for(int k=0;k<4;k++)s+=(color[4*i+k]>>(8*j))&255;
    output[3*i+j]=(unsigned char)(s>>2);
  }
}
