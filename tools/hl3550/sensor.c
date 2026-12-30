// ego_rgb at the MuJoCo camera pose. The published sensor explicitly disables
// shadows and reflections. The depth buffer retains genuine arm occlusion.
// All five scenes share this renderer. No task, seed or object labels enter it.
#include <math.h>
#include <stdint.h>
#include <string.h>
#define API(x) __attribute__((export_name(#x)))
#define MAXG 100
#define NV 12000
#define NT 20000
#define PI 3.14159265358979323846f
#define width 128
#define height 128
#define NP (128*128)
typedef struct {float x,y,z;} V;
typedef struct {V p,n;} Vertex;
typedef struct {int a,b,c;} Triangle;
typedef struct {int nv,nt;float s[3];V c;float spec,shine,bound;} Shape;
typedef struct {V light;float x,y,w;} Pt;
static inline V vec(float x,float y,float z){return (V){x,y,z};}
static inline V mul(V v,float f){return vec(v.x*f,v.y*f,v.z*f);}
static inline V xmul(V a,V b){return vec(a.x*b.x,a.y*b.y,a.z*b.z);}
static inline V add(V a,V b){return vec(a.x+b.x,a.y+b.y,a.z+b.z);}
static inline V sub(V a,V b){return vec(a.x-b.x,a.y-b.y,a.z-b.z);}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V normal(V v){return mul(v,1.f/sqrtf(dot(v,v)+1e-24f));}
static inline V mt(const float *r,V v){return vec(dot(vec(r[0],r[1],r[2]),v),dot(vec(r[3],r[4],r[5]),v),dot(vec(r[6],r[7],r[8]),v));}
static inline V column(const float *r,int i){return vec(r[i],r[i+3],r[i+6]);}
static inline int clampi(int x,int max){return x<0?0:x>max?max:x;}
static inline float positive(float x){return x<0.f?0.f:x;}
static inline float cross(float ax,float ay,float bx,float by){return ax*by-bx*ay;}

static Vertex vertices[NV];
static Pt view[NV];
static Triangle faces[NT];
static Shape shapes[MAXG+1];
static V lamp[3],axis[3],power[4],reflect[3],ambient;
static float attrs[MAXG][12],pose[MAXG*12+4*12],optics[72];
static uint8_t pixels[NP*3],texture[3*350000];
static int offsets[10];
static float depths[NP][4];
static uint32_t rgba[NP][4],table[NP][4];
static int count,nv,nt;
static float focal,nearplane,farplane;
API(buff) void *buff(int i){
    switch(i){case 0:return attrs;case 1:return pose;case 2:return pixels;case 3:return optics;default:return texture;}
}
static void vertex(V p,V n){vertices[nv++]=(Vertex){p,n};}
static void tri(int a,int b,int c){faces[nt++]=(Triangle){a,b,c};}
static void quad(int a,int b,int c,int d){tri(a,b,c);tri(a,c,d);}
static void cube(Shape *g){
    for(int i=0;i<3;i++)for(int f=-1;f<=1;f+=2){
        int a=nv;
        for(int k=0;k<4;k++){
            float p[3],n[3]={0};
            n[i]=f;p[i]=f*g->s[i];
            int j=(i+1)%3,l=(i+2)%3;
            p[j]=(k==1||k==2?1:-1)*g->s[j];
            p[l]=(k<2?-f:f)*g->s[l];
            vertex(vec(p[0],p[1],p[2]),vec(n[0],n[1],n[2]));
        }
        quad(a,a+1,a+2,a+3);
    }
}
static void lathe(Shape *g,int type){
    const int slices=28,bands=8;
    float r=g->s[0],h=(type==2||type==4)?0:g->s[1];
    for(int ring=0;ring<=(type==5?3:bands*2+1);ring++){
        float az=type==5?(ring==0?-PI/2:ring==3?PI/2:0):
            (ring<=bands?ring-bands:ring-bands-1)*PI/(2*bands);
        float a=cosf(az),b=sinf(az),z=r*b+((type==5?ring<2:ring<=bands)?-h:h);
        if(type==5)z=ring<2?-h:h;
        for(int k=0;k<slices;k++){
            float x=cosf(k*2*PI/slices),y=sinf(k*2*PI/slices);
            vertex(vec(r*x,r*y,z),vec(a*x,a*y,b));
            if(type==4){
                V v=vec(a*x,a*y,b);float *s=g->s;
                vertices[nv-1]=(Vertex){vec(s[0]*v.x,s[1]*v.y,s[2]*v.z),normal(vec(v.x/s[0],v.y/s[1],v.z/s[2]))};
            }else if(type!=5){vertices[nv-1].p.x*=a;vertices[nv-1].p.y*=a;}
        }
        int v=nv-slices;
        if(type==5&&(ring==0||ring==3)){
            for(int k=1;k<slices-1;k++)tri(v,v+k+(ring==0),v+k+(ring!=0));
        }else if(ring>0&&(type!=5||ring==2)){
            for(int k=0;k<slices;k++){
                int a=v+k,b=v+(k+1)%slices;
                quad(a-slices,b-slices,b,a);
            }
        }
    }
}
static inline V get(const float *f){return vec(f[0],f[1],f[2]);}

static inline V rgb(const uint8_t *p){return vec(p[0],p[1],p[2]);}
static inline V mix(V a,V b,float t){return add(a,mul(sub(b,a),t));}
static inline float low(float a,float b,float c){return fminf(a,fminf(b,c));}
static inline float high(float a,float b,float c){return fmaxf(a,fmaxf(b,c));}
static inline uint32_t color(V v){
    return clampi(v.x+.5f,255)|(clampi(v.y+.5f,255)<<8)|(clampi(v.z+.5f,255)<<16);
}

static V sample(int l,float u,float v){
    int size=512>>l;
    u=u*size-.5f;v=v*size-.5f;
    int x=(int)floorf(u),y=(int)floorf(v);
    int x0=3*(x&(size-1)),x1=3*((x+1)&(size-1));
    int y0=3*size*(y&(size-1)),y1=3*size*((y+1)&(size-1));
    const uint8_t *a=texture+offsets[l];
    return mix(mix(rgb(a+y0+x0),rgb(a+y0+x1),u-x),mix(rgb(a+y1+x0),rgb(a+y1+x1),u-x),v-y);
}
// Fixed overhead camera and static, uniformly textured floor. Build its
// filtered background from the actual model texture once per compiled scene.
static void floorgrid(void){
    for(int l=1;l<10;l++){
        int w=512>>l;
        offsets[l]=offsets[l-1]+12*w*w;
        uint8_t *a=texture+offsets[l-1],*b=texture+offsets[l];
        for(int y=0;y<w;y++)for(int x=0;x<w;x++)for(int i=0;i<3;i++){
            int m=(2*y*2*w+2*x)*3+i;
            *b++=(a[m]+a[m+3]+a[m+6*w]+a[m+6*w+3]+2)/4;
        }
    }
    float scale=optics[65]/focal,freq=optics[66]*.5f;
    float lod=log2f(freq*512*scale);
    int l=clampi((int)floorf(lod),8);
    for(int i=0;i<NP;i++){
        float u=(shapes[0].s[0]+optics[63]+(i%128-63.5f)*scale)*freq;
        float v=(shapes[0].s[1]-optics[64]+(i/128-63.5f)*scale)*freq;
        uint32_t c=color(mix(sample(l,u,v),sample(l+1,u,v),lod-l));
        for(int t=0;t<4;t++)table[i][t]=c;
    }
}
API(init) int init(int n){
    if(n<1||n>MAXG||attrs[0][0]!=0)return -1;
    count=n;nv=nt=0;
    for(int i=0;i<n;i++){
        float *a=attrs[i];Shape *g=shapes+i;
        int t=a[0];
        g->nt=nt;g->nv=nv;memcpy(g->s,a+1,12);
        g->c=mul(get(a+4),255);g->spec=255*a[8];g->shine=128*a[9];g->bound=a[10];
        if(i==0||a[7]==0.f)continue;
        if(t==6)cube(g);
        else if(t>=2&&t<=5)lathe(g,t);
        else return -2;
        if(nv>NV-500||nt>NT-900)return -3;
    }
    shapes[n].nt=nt;shapes[n].nv=nv;
    for(int i=0;i<3;i++){
        const float *o=optics+17*i;
        lamp[i]=get(o);axis[i]=normal(get(o+3));power[i]=get(o+6);reflect[i]=get(o+9);
    }
    ambient=get(optics+51);power[3]=get(optics+54);
    focal=64.f/tanf(optics[57]*PI/360.f);
    nearplane=optics[58];farplane=optics[59];
    floorgrid();
    return nt;
}
static V illuminate(Shape *g,V p,V n,V eye,V back){
    V light=add(ambient,mul(power[3],positive(dot(back,n))));
    V specular={0};
    for(int h=0;h<3;h++){
        V d=sub(lamp[h],p);
        float incidence=dot(d,n);
        if(incidence<=0.f)continue;
        const float *c=optics+17*h+12;
        float dd=dot(d,d),r=sqrtf(dd);
        d=mul(d,1.f/r);
        float spot=-dot(axis[h],d);
        if(spot<c[3])continue;
        float w=(c[4]>0?powf(positive(spot),c[4]):1.f)/(c[0]+r*c[1]+dd*c[2]);
        light=add(light,mul(power[h],incidence/r*w));
        if(h<2){
            V half=normal(add(eye,d));
            float v=positive(dot(half,n));
            if(v>.4f)specular=add(specular,mul(reflect[h],powf(v,g->shine)*w));
        }
    }
    V result=add(xmul(g->c,light),mul(specular,g->spec));
    return vec(fminf(result.x,255),fminf(result.y,255),fminf(result.z,255));
}
static inline void project(Pt *v){
    v->w=1.f/v->w;
    v->x=width*.5f+focal*v->x*v->w;
    v->y=height*.5f-focal*v->y*v->w;
    v->x=__builtin_nearbyintf(v->x*256.f)/256.f; v->y=__builtin_nearbyintf(v->y*256.f)/256.f;
}
static void draw(Pt a,Pt b,Pt c){
    project(&a);project(&b);project(&c);
    float x=a.x,y=a.y,i=b.x,j=b.y,k=c.x,l=c.y;
    float det=cross(k-x,l-y,i-x,j-y);
    if(det<.00001f)return;
    int lo=clampi(low(x,i,k),width),hi=clampi(ceilf(high(x,i,k)),width);
    int bot=clampi(low(y,j,l),height),top=clampi(ceilf(high(y,j,l)),height);
    if(lo>=hi||bot>=top)return;
    const float s[4]={-.125f,.375f,-.375f,.125f},r[4]={.375f,.125f,-.125f,-.375f};
    float du[4],dv[4],iu=y-l,iv=j-y;
    float au=.375f*(fabsf(k-x)+fabsf(l-y)),av=.375f*(fabsf(j-y)+fabsf(i-x));
    float aw=.375f*(fabsf(k-i)+fabsf(j-l));
    for(int u=0;u<4;u++){du[u]=cross(k-x,l-y,s[u],r[u]);dv[u]=cross(s[u],r[u],i-x,j-y);}
    float inv=1.f/det,da=a.w*inv,db=b.w*inv,dc=c.w*inv;
    for(int row=bot;row<top;row++){
        float dx=lo+.5f-x,dy=row+.5f-y;
        float u=cross(k-x,l-y,dx,dy),v=cross(dx,dy,i-x,j-y);
        int p=row*width+lo;
        for(int col=lo;col<hi;col++,p++,u+=iu,v+=iv){
            float w=det-u-v;
            if(u< -au||v< -av||w< -aw)continue;
            float m0=w*da,m1=u*db,m2=v*dc,sum=m0+m1+m2;
            int whole=u>au&&v>av&&w>aw,mask=0;
            for(int t=0;t<4;t++){
                float U=u+du[t],V0=v+dv[t];
                if(!whole&&(U<0||V0<0||U+V0>det))continue;
                float z=sum+du[t]*(db-da)+dv[t]*(dc-da);
                if(z<depths[p][t])continue;
                mask|=1<<t;depths[p][t]=z;
            }
            if(!mask)continue;
            float rec=1.f/sum;
            uint32_t c0=color(mul(add(mul(a.light,m0),add(mul(b.light,m1),mul(c.light,m2))),rec));
            if(mask==15)for(int t=0;t<4;t++)rgba[p][t]=c0;
            else for(int t=0;t<4;t++)if(mask&(1<<t))
                rgba[p][t]=c0;
        }
    }
}

API(render) void render(void){
    const float *eye=pose+12*count,*r=eye+12;
    V e=get(eye),right=column(r,0),up=column(r,1),back=column(r,2);
    float ground=1.f/(e.z-pose[2]);
    for(int j=0;j<NP;j++)for(int t=0;t<4;t++)depths[j][t]=ground;
    memcpy(rgba,table,sizeof(table));
    // Only the opaque items enter the camera frustum in this model. The two
    // translucent perimeter lights stay behind the edge of the work surface.
    for(int i=1;i<count;i++){
        Shape *g=shapes+i;
        V p=get(pose+3*i),d=sub(p,e);
        const float *body=pose+3*count+9*i;
        float z=-dot(d,back),limit=64*z/focal+g->bound*1.04f;
        if(z-g->bound>farplane||z+g->bound<nearplane||fabsf(dot(d,right))>limit||fabsf(dot(d,up))>limit)continue;
        int start=g->nv,end=shapes[i+1].nv;
        for(int j=start;j<end;j++){
            Vertex u=vertices[j];Pt *a=view+j;
            V point=add(p,mt(body,u.p)),local=sub(point,e);
            a->x=dot(right,local);a->y=dot(up,local);a->w=-dot(back,local);
            a->light=illuminate(g,point,mt(body,u.n),normal(mul(local,-1)),back);
        }
        for(int j=g->nt;j<shapes[i+1].nt;j++){
            Triangle f=faces[j];
            Pt a=view[f.a],b=view[f.b],c=view[f.c];
            if(a.w>=nearplane&&b.w>=nearplane&&c.w>=nearplane)draw(a,b,c);
        }
    }
    uint8_t *o=pixels;
    for(int p=0;p<width*height;p++){
        uint32_t *v=rgba[p];
        for(int t=0;t<24;t+=8){
            *o++=(((v[0]>>t)&255)+((v[1]>>t)&255)+((v[2]>>t)&255)+((v[3]>>t)&255)+2)>>2;
        }
    }
}
