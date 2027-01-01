// Single-sample RGB rasterizer for the native head camera. Geometry, textures,
// frustum and lights come from MjvScene. The controller receives only pixels
// and the held packet from exposure. No map or body pose crosses that boundary.
// The renderer differs from the host OpenGL implementation. See the paired
// optical checks in tools/zllm-gait.
#include <stdint.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include "vision.h"

#define SHOW(name) __attribute__((export_name(#name)))
enum { W=HW_WIDTH, H=HW_HEIGHT, LEVELS=10, MAX_MESH=128, MAX_TEX=32 };
typedef struct { float x,y,z; } V;
typedef struct { V xyz; float u,v; } Point;
typedef struct { int n,nf; const V *xyz; const uint16_t *indices; } Mesh;
typedef struct { int count; int width[LEVELS]; uint8_t *pixel[LEVELS]; } Texture;
typedef struct {
    float body,mesh,tex,specular,shine;
    V scale,pos;
    float mat[9];
    V color;
    float u,v,radius,type,group;
} Shape;
typedef struct {
    float near,top,ambient,diffuse,gloss,ambient2,diffuse2,gloss2;
    V sun;
    Shape shape[];
} Scene;
_Static_assert(sizeof(Shape)==28*4,"shape ABI");
_Static_assert(sizeof(Scene)==11*4,"scene ABI");

static Mesh meshes[MAX_MESH];
static Texture tex[MAX_TEX];
static Point *points;
static float zBuff[H*W];
static uint8_t *out;
static float focal;
static V sky;
static const Scene *scene;
static const V back={0,0,-1};
static V sun;

static inline V add(V a,V b) { return (V){a.x+b.x,a.y+b.y,a.z+b.z}; }
static inline V sub(V a,V b) { return (V){a.x-b.x,a.y-b.y,a.z-b.z}; }
static inline V scale(V a,float k) { return (V){a.x*k,a.y*k,a.z*k}; }
static inline V mul(V a,V b) { return (V){a.x*b.x,a.y*b.y,a.z*b.z}; }
static inline float dot(V a,V b){ return a.x*b.x+a.y*b.y+a.z*b.z; }
static inline V cross(V a,V b){
    return (V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};
}
static inline V normalize(V a){ return scale(a,1.f/sqrtf(fmaxf(dot(a,a),1e-32f))); }
static inline V axes(const float *m,V x) {
    return (V){m[0]*x.x+m[1]*x.y+m[2]*x.z,
               m[3]*x.x+m[4]*x.y+m[5]*x.z,
               m[6]*x.x+m[7]*x.y+m[8]*x.z};
}
static inline V rgb(const uint8_t *a){ return (V){a[0],a[1],a[2]}; }
static inline V lerp(V a,V b,float f){ return add(a,scale(sub(b,a),f)); }
static inline float clamp01(float x){return fminf(1,fmaxf(x,0));}
static inline void store(uint8_t *p,V v) {
    p[0]=(uint8_t)(v.x+.5f);p[1]=(uint8_t)(v.y+.5f);p[2]=(uint8_t)(v.z+.5f);
}

SHOW(eye_library) int eye_library(const uint32_t *bank) {
    int n=*bank++,largest=0;
    if(n<1||n>MAX_MESH)return -1;
    for(int i=0;i<n;i++) {
        Mesh *m=meshes+i;
        m->n=*bank++;m->nf=*bank++;
        if(m->n>largest)largest=m->n;
        m->xyz=(const V*)bank;
        bank+=3*m->n;
        m->indices=(const uint16_t*)bank;
        bank+=(3*m->nf+1)/2;
    }
    free(points);
    points=malloc(largest*sizeof(Point));
    return points?n:-2;
}

SHOW(eye_texture) int eye_texture(int id,int width,uint8_t *bytes) {
    if(id<0||id>=MAX_TEX||width>512||width<2)return -1;
    Texture *t=tex+id;
    for(int i=1;i<t->count;i++) free(t->pixel[i]);
    t->count=1;
    t->width[0]=width;
    t->pixel[0]=bytes;
    for(int i=1;i<LEVELS && width>1;i++) {
        int w=width/2;
        uint8_t *p=malloc(3*w*w);
        if(!p)return -1;
        for(int y=0;y<w;y++)for(int x=0;x<w;x++) {
            const uint8_t *a=bytes+6*(x+width*y);
            for(int j=0;j<3;j++)
                p[3*(x+w*y)+j]=(a[j]+a[3+j]+a[3*width+j]+a[3*width+3+j]+2)/4;
        }
        t->width[i]=width=w;
        t->pixel[i]=bytes=p;
        t->count++;
    }
    return t->count;
}
static V sample2d(const Texture *t,int l,float u,float v) {
    const int n=t->width[l];
    const uint8_t *p=t->pixel[l];
    float x=(u-floorf(u))*(float)n-.5f, y=(v-floorf(v))*(float)n-.5f;
    int a=(int)floorf(x),b=(int)floorf(y);
    x-=a;y-=b;
    if(a<0)a=n-1;
    if(b<0)b=n-1;
    int c=a+1<n?a+1:0,d=b+1<n?b+1:0;
    const uint8_t *r=p+3*n*b,*s=p+3*n*d;
    return lerp(lerp(rgb(r+3*a),rgb(r+3*c),x),lerp(rgb(s+3*a),rgb(s+3*c),x),y);
}

static inline float specular(V normal,V light,V observer,float gloss,float exponent) {
    if(dot(normal,light)<=0)return 0;
    float s=clamp01(dot(normal,normalize(add(light,observer))));
    return gloss*powf(s,exponent);
}

typedef struct { float x,y,w,u,v; } Screen;
static inline Screen project(Point p) {
    float k=1.f/p.xyz.z;
    return (Screen){W*.5f+focal*k*p.xyz.x,H*.5f+focal*k*p.xyz.y,k,p.u*k,p.v*k};
}

static inline float lo(float a,float b,float c){return fminf(a,fminf(b,c));}
static inline float hi(float a,float b,float c){return fmaxf(a,fmaxf(b,c));}
static void triangle(const Shape *shape,Screen a,Screen b,Screen c,V color) {
    int x0=(int)fmaxf(0,ceilf(lo(a.x,b.x,c.x)-.5f));
    int y0=(int)fmaxf(0,ceilf(lo(a.y,b.y,c.y)-.5f));
    int x1=(int)fminf(W-1,floorf(hi(a.x,b.x,c.x)-.5f));
    int y1=(int)fminf(H-1,floorf(hi(a.y,b.y,c.y)-.5f));
    if(x1<x0||y1<y0)return;
    float bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
    float denom=bx*cy-by*cx;
    if(denom>=-1e-10f)return;
    float inv=1.f/denom;
    float dbx=cy*inv,dby=-cx*inv,dcx=-by*inv,dcy=bx*inv;
    float wx=(b.w-a.w)*dbx+(c.w-a.w)*dcx;
    float wy=(b.w-a.w)*dby+(c.w-a.w)*dcy;
    float ux=(b.u-a.u)*dbx+(c.u-a.u)*dcx;
    float uy=(b.u-a.u)*dby+(c.u-a.u)*dcy;
    float vx=(b.v-a.v)*dbx+(c.v-a.v)*dcx;
    float vy=(b.v-a.v)*dby+(c.v-a.v)*dcy;
    const Texture *t=shape->tex<0?NULL:&tex[(int)shape->tex];
    for(int y=y0;y<=y1;y++) {
        float j=y+.5f-a.y;
        int k=y*W+x0;
        for(int x=x0;x<=x1;x++,k++) {
            float i=x+.5f-a.x;
            float tb=i*dbx+j*dby,tc=i*dcx+j*dcy;
            if(tb<-.000001f||tc<-.000001f||tb+tc>1.000001f)continue;
            float w=a.w+wx*i+wy*j;
            if(w<=zBuff[k])continue;
            zBuff[k]=w;
            if(!t) { store(out+3*k,scale(color,255));continue; }
            float z=1.f/w;
            float u=(a.u+ux*i+uy*j)*z,v=(a.v+vx*i+vy*j)*z;
            float dudx=(ux-u*wx),dudy=(uy-u*wy),dvdx=(vx-v*wx),dvdy=(vy-v*wy);
            float rho=fmaxf(dudx*dudx+dvdx*dvdx,dudy*dudy+dvdy*dvdy);
            float r=z*t->width[0];
            float lod=fmaxf(0,.5f*log2f(fmaxf(1,r*r*rho)));
            int l=(int)fminf(t->count-1,lod);
            V val=sample2d(t,l,u,v);
            if (l<t->count-1)val=lerp(val,sample2d(t,l+1,u,v),lod-l);
            store(out+3*k,mul(val,color));
        }
    }
}

static inline Point clip(Point a,Point b,float near) {
    float p=(near-a.xyz.z)/(b.xyz.z-a.xyz.z);
    return (Point){lerp(a.xyz,b.xyz,p),a.u+(b.u-a.u)*p,a.v+(b.v-a.v)*p};
}

static void face(const Shape *s,Point a,Point b,Point c) {
    float near=scene->near;
    if (hi(a.xyz.z,b.xyz.z,c.xyz.z)<near)return;
    V n=cross(sub(b.xyz,a.xyz),sub(c.xyz,a.xyz));
    if(dot(n,a.xyz)>=0)return;
    n=normalize(n);
    float light=scene->ambient+scene->ambient2+
        scene->diffuse*fmaxf(0,dot(n,back))+scene->diffuse2*fmaxf(0,dot(n,sun));
    V eye=normalize(scale(add(add(a.xyz,b.xyz),c.xyz),-1));
    float spec=s->specular*(
        specular(n,back,eye,scene->gloss,s->shine*128)+
        specular(n,sun,eye,scene->gloss2,s->shine*128));
    V rgb=scale(s->color,light);
    rgb=(V){clamp01(rgb.x+spec),clamp01(rgb.y+spec),clamp01(rgb.z+spec)};
    if(lo(a.xyz.z,b.xyz.z,c.xyz.z)>=near) {
        triangle(s,project(a),project(b),project(c),rgb);
        return;
    }
    Point p[3]={a,b,c},prev=c;
    Screen q[4];
    int count=0;
    for(int j=0;j<3;j++) {
        int prevIn=prev.xyz.z>=near,in=p[j].xyz.z>=near;
        if(in!=prevIn)q[count++]=project(clip(prev,p[j],near));
        if(in)q[count++]=project(p[j]);
        prev=p[j];
    }
    for(int k=2;k<count;k++) triangle(s,q[0],q[k-1],q[k],rgb);
}

static void product(float *dst,const float *a,const float *b){
    for(int i=0;i<3;i++) for(int j=0;j<3;j++)
        dst[3*i+j]=a[3*i]*b[j]+a[3*i+1]*b[3+j]+a[3*i+2]*b[6+j];
}
static inline V read3(const double *d){return (V){(float)d[0],(float)d[1],(float)d[2]};}

SHOW(eye_render) int eye_render(const Scene *optics,int count,const double *positions,
                               const double *rotations,const double *center,
                               const double *camera,uint8_t *rgb) {
    out=rgb;scene=optics;focal=(H*.5f)*scene->near/scene->top;
    memset(zBuff,0,sizeof zBuff);
    V pos=read3(center);
    float view[9];
    // x follows the lens right, y is down, z is positive depth.
    for(int i=0;i<3;i++)for(int j=0;j<3;j++)
        view[3*i+j]=(float)camera[3*j+i]*(i?-1:1);
    sun=scale(axes(view,scene->sun),-1);
    float tx=W*.5f/focal,ty=H*.5f/focal;
    float dx=sqrtf(1+tx*tx),dy=sqrtf(1+ty*ty);
    int visible=0;
    for(int n=0;n<count;n++) {
        const Shape *g=scene->shape+n;
        const Mesh *m=meshes+(int)g->mesh;
        int id=(int)g->body;
        float body[9],comb[9],r[9];
        for(int k=0;k<9;k++)body[k]=(float)rotations[9*id+k];
        V offset=add(read3(positions+3*id),axes(body,g->pos));
        V p=axes(view,sub(offset,pos));
        const float rad=g->radius;
        if(p.z+rad<scene->near||fabsf(p.x)-p.z*tx>rad*dx||fabsf(p.y)-p.z*ty>rad*dy) continue;
        product(comb,view,body);
        product(r,comb,g->mat);
        for(int j=0;j<m->n;j++) {
            V local=mul(g->scale,m->xyz[j]);
            float u=g->type==0?.5f*local.x*g->u-.5f:.5f*(local.x+g->scale.x)*g->u;
            float v=g->type==0?-.5f*local.y*g->v-.5f:.5f*(g->scale.y-local.y)*g->v;
            points[j]=(Point){add(p,axes(r,local)),u,v};
        }
        const uint16_t *f=m->indices;
        for(int j=0;j<m->nf;j++,f+=3) face(g,points[f[0]],points[f[1]],points[f[2]]);
        visible++;
    }
    // Same low/high sky colours as simulation.robot.mount_camera's scene.
    for(int j=0;j<H;j++)for(int i=0;i<W;i++) {
        int k=W*j+i;
        if(zBuff[k])continue;
        float z=view[2]*(i+.5f-W*.5f)+view[5]*(j+.5f-H*.5f)+view[8]*focal;
        float h=clamp01(z/focal);
        sky=lerp((V){240,245,250},(V){194,214,235},h);
        store(rgb+3*k,sky);
    }
    return visible;
}
