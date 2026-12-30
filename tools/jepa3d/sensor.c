// Small CPU rasterizer for the four-color MJCF, including real arm occlusion.
// Positions, rotations, texture UVs, lights and camera poses come from MuJoCo.
// This module has no controller, labels, task IDs, state machine or seed input.
#include <math.h>
#include <stdint.h>
#include <string.h>
#define API(x) __attribute__((export_name(#x)))
#define MAXG 100
#define NV 12000
#define NT 20000
#define PI 3.14159265358979323846f
#define SS 1024
#define NP (320*240)
typedef struct {float x,y,z;} V;
typedef struct {V p,n;float u,v;} Vertex;
typedef struct {int a,b,c;} Triangle;
typedef struct {int nv,nt;float s[3];V c;float alpha,spec,shine;int tex;} Shape;
typedef struct {V pos;V light;float key,u,v;float x,y,w;} Pt;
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
static Vertex vertices[NV],world[NV];
static Pt view[NV];
static Triangle faces[NT];
static Shape shapes[MAXG+1];
static uint8_t texels[4][65536]; // RGB8, 128^2 down to 1^2
static int offsets[8];
static V lamp[4],power[4],reflect[4],ambient;
static float attrs[MAXG][12],pose[MAXG*12+4*12],optics[48],mesh[20];
static uint8_t pixels[(NP+8192)*3];
static float depths[NP][4],shadow[SS*SS];
static uint32_t rgba[NP][4];
static int count,nv,nt;
API(buff) void *buff(int i){
    switch(i){case 0:return attrs;case 1:return pose;case 2:return pixels;case 3:return optics;case 4:return mesh;default:return texels[i-5];}
}
static void vertex(V p,V n,float u,float v){vertices[nv++]=(Vertex){p,n,u,v};}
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
            vertex(vec(p[0],p[1],p[2]),vec(n[0],n[1],n[2]),0,0);
        }
        quad(a,a+1,a+2,a+3);
    }
}
static void lathe(Shape *g,int type){
    const int slices=24,bands=6;
    float r=g->s[0],h=type==2?0:g->s[1];
    for(int ring=0;ring<=(type==5?3:bands*2+1);ring++){
        float az=type==5?(ring==0?-PI/2:ring==3?PI/2:0):
            (ring<=bands?ring-bands:ring-bands-1)*PI/(2*bands);
        float a=cosf(az),b=sinf(az),z=r*b+((type==5?ring<2:ring<=bands)?-h:h);
        if(type==5)z=ring<2?-h:h;
        for(int k=0;k<slices;k++){
            float x=cosf(k*2*PI/slices),y=sinf(k*2*PI/slices);
            vertex(vec(r*x,r*y,z),vec(a*x,a*y,b),0,0);
            if(type!=5){vertices[nv-1].p.x*=a;vertices[nv-1].p.y*=a;}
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
API(init) int init(int n){
    if(n!=92)return -1;
    count=n;nv=nt=0;
    for(int i=0;i<n;i++){
        float *a=attrs[i];Shape *g=shapes+i;
        int t=a[0];
        g->nt=nt;g->nv=nv;memcpy(g->s,a+1,12);
        g->c=mul(get(a+4),255);g->alpha=a[7];g->spec=a[8];g->shine=a[9];g->tex=a[10];
        if(t==0){g->s[2]=.00001f;cube(g);}
        else if(t==6)cube(g);
        else if(t==2||t==3||t==5)lathe(g,t);
        else if(t==7){
            int start=nv;
            for(int k=0;k<4;k++)vertex(get(mesh+3*k),vec(1,0,0),mesh[12+2*k],mesh[13+2*k]);
            quad(start,start+1,start+2,start+3);
        }else return -2;
        if(nv>NV-500||nt>NT-900)return -3;
    }
    shapes[n].nt=nt;shapes[n].nv=nv;
    for(int i=0;i<4;i++){
        lamp[i]=normal(get(optics+9*i));power[i]=get(optics+9*i+3);reflect[i]=get(optics+9*i+6);
    }
    ambient=get(optics+36);
    for(int k=0;k<4;k++)for(int l=1;l<8;l++){
        int w=128>>l;
        offsets[l]=offsets[l-1]+12*w*w;
        uint8_t *a=texels[k]+offsets[l-1],*b=texels[k]+offsets[l];
        for(int y=0;y<w;y++)for(int x=0;x<w;x++)for(int i=0;i<3;i++){
            int m=(2*y*2*w+2*x)*3+i;
            *b++=(a[m]+a[m+3]+a[m+6*w]+a[m+6*w+3]+2)/4;
        }
    }
    return nt;
}
static inline V rgb(const uint8_t *p){return vec(p[0],p[1],p[2]);}
static inline V mix(V a,V b,float t){return add(a,mul(sub(b,a),t));}
static V sample(int id,int l,float u,float v){
    int size=128>>l;
    u=u*size-.5f;v=v*size-.5f;
    int x=(int)floorf(u),y=(int)floorf(v);
    const uint8_t *a=texels[id]+offsets[l];
    int x0=clampi(x,size-1)*3,x1=clampi(x+1,size-1)*3;
    int y0=clampi(y,size-1)*size*3,y1=clampi(y+1,size-1)*size*3;
    return mix(mix(rgb(a+y0+x0),rgb(a+y0+x1),u-x),mix(rgb(a+y1+x0),rgb(a+y1+x1),u-x),v-y);
}
static float skewx,skewy;
static inline float sx(V v){return SS*(.5f+(v.x-v.z*skewx)*.9f);}
static inline float sy(V v){return SS*(.55f+(v.y-v.z*skewy)*.9f);}
static inline float low(float a,float b,float c){return fminf(a,fminf(b,c));}
static inline float high(float a,float b,float c){return fmaxf(a,fmaxf(b,c));}
static void shadeface(V a,V b,V c){
    float x=sx(a),y=sy(a),i=sx(b),j=sy(b),k=sx(c),l=sy(c);
    float det=cross(i-x,j-y,k-x,l-y);
    if(det<.001f)return;
    int lo=clampi(low(x,i,k),SS-1),hi=clampi(high(x,i,k),SS-1);
    int bot=clampi(low(y,j,l),SS-1),top=clampi(high(y,j,l),SS-1);
    float uz=(b.z-a.z)/det,vz=(c.z-a.z)/det;
    for(int row=bot;row<=top;row++){
        float dx=lo+.5f-x,dy=row+.5f-y;
        float u=cross(dx,dy,k-x,l-y),v=cross(i-x,j-y,dx,dy);
        for(int col=lo;col<=hi;col++,u+=l-y,v-=j-y){
            if(u>=0&&v>=0&&u+v<=det){
                float z=a.z+uz*u+vz*v;
                int p=row*SS+col;if(z>shadow[p])shadow[p]=z;
            }
        }
    }
}
static inline float lit(V p){
    int x=sx(p),y=sy(p);
    if(p.z<-.2f){
        // The table top casts its silhouette onto the floor.
        float a=p.x-p.z*skewx,b=p.y-p.z*skewy;
        if(a>=-.46f&&a<=.46f&&b>=-.26f&&b<=.38f)return 0;
    }
    return (unsigned)x>=SS||(unsigned)y>=SS||shadow[SS*y+x]<p.z+.0016f;
}
static int width,height;
static float focal,nearplane,farplane;
static uint32_t blend(uint32_t a,uint32_t b,int t){
    int r=(((a&255)*(256-t)+(b&255)*t)+128)>>8;
    int g=((((a>>8)&255)*(256-t)+((b>>8)&255)*t)+128)>>8;
    int h=(((a>>16)*(256-t)+(b>>16)*t)+128)>>8;
    return r|(g<<8)|(h<<16);
}
static inline uint32_t color(V v){
    return clampi(v.x+.5f,255)|(clampi(v.y+.5f,255)<<8)|(clampi(v.z+.5f,255)<<16);
}
static inline uint32_t paint(Shape *g,Pt a,Pt b,Pt c,float w0,float w1,float w2){
    V light=add(mul(a.light,w0),add(mul(b.light,w1),mul(c.light,w2)));
    V pos=add(mul(a.pos,w0),add(mul(b.pos,w1),mul(c.pos,w2)));
    float key=(w0*a.key+w1*b.key+w2*c.key)*lit(pos);
    V albedo=g->c;
    if(g->tex>=0){
        float u=w0*a.u+w1*b.u+w2*c.u,v=w0*a.v+w1*b.v+w2*c.v;
        int l=g->s[0];float t=g->s[1];
        albedo=mix(sample(g->tex,l,u,v),sample(g->tex,l+1,u,v),t);
    }
    return color(xmul(albedo,add(light,mul(power[0],key))));
}
static inline void project(Pt *v){
    v->w=1.f/v->w;
    v->x=width*.5f+focal*v->x*v->w;
    v->y=height*.5f-focal*v->y*v->w;
}
static void draw(Shape *g,Pt a,Pt b,Pt c){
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
            uint32_t c0=paint(g,a,b,c,m0*rec,m1*rec,m2*rec);
            if(mask==15&&g->alpha>=1)for(int t=0;t<4;t++)rgba[p][t]=c0;
            else for(int t=0;t<4;t++)if(mask&(1<<t))
                rgba[p][t]=g->alpha>=1.f?c0:blend(rgba[p][t],c0,(int)(g->alpha*256));
        }
    }
}
static inline Pt clip(Pt a,Pt b){
    float t=(nearplane-a.w)/(b.w-a.w);
    return (Pt){mix(a.pos,b.pos,t),mix(a.light,b.light,t),a.key+t*(b.key-a.key),
        a.u+t*(b.u-a.u),a.v+t*(b.v-a.v),a.x+t*(b.x-a.x),a.y+t*(b.y-a.y),nearplane};
}
static inline void face(Shape *g,Pt a,Pt b,Pt c){
    int i=a.w>=nearplane,j=b.w>=nearplane,k=c.w>=nearplane;
    if(!(i||j||k)||low(a.w,b.w,c.w)>farplane)return;
    if(i&&j&&k)draw(g,a,b,c);
    else{
        Pt p[]={a,b,c,a},v[4];int n=0;
        for(int t=0;t<3;t++){
            if(p[t].w>=nearplane)v[n++]=p[t];
            if((p[t].w>=nearplane)!=(p[t+1].w>=nearplane))v[n++]=clip(p[t],p[t+1]);
        }
        draw(g,v[0],v[1],v[2]);if(n==4)draw(g,v[0],v[2],v[3]);
    }
}
static inline float shine(float v){for(int k=0;k<6;k++)v*=v;return v;}
static void camera(int id,int offset){
    const float *eye=pose+12*count+3*id,*r=pose+12*count+12+9*id;
    V e=get(eye),right=column(r,0),up=column(r,1),back=column(r,2);
    width=id==1?320:64;height=id==1?240:64;
    focal=.5f*height/tanf(optics[39+id]*PI/360.f);
    nearplane=optics[43];farplane=optics[44];
    memset(depths,0,width*height*sizeof(*depths));
    memset(rgba,0,width*height*sizeof(*rgba));
    lamp[3]=back;
    for(int translucent=0;translucent<=1;translucent++)for(int i=0;i<count;i++){
        Shape *g=shapes+i;
        if((g->alpha<1.f)!=translucent)continue;
        int start=g->nv,end=shapes[i+1].nv,bits=31;
        for(int j=start;j<end;j++){
            Vertex *u=world+j;Pt *a=view+j;
            V p=sub(u->p,e);
            a->x=dot(right,p);a->y=dot(up,p);a->w=-dot(back,p);
            float x=focal*a->x,y=focal*a->y;
            bits&=(a->w<nearplane)|((x<-.5f*width*a->w)<<1)|((x>.5f*width*a->w)<<2)|
                  ((y<-.5f*height*a->w)<<3)|((y>.5f*height*a->w)<<4);
        }
        if(bits)continue;
        if(g->tex>=0){
            float lod=log2f(fmaxf(.0001f,128*view[start].w/(.0396f*focal)));
            lod=fmaxf(0.f,fminf(6.999f,lod));
            g->s[0]=floorf(lod);g->s[1]=lod-g->s[0];
        }
        for(int j=start;j<end;j++){
            Vertex *u=world+j;Pt *a=view+j;
            a->pos=u->p;a->u=u->u;a->v=u->v;a->light=ambient;
            a->key=positive(dot(lamp[0],u->n));
            V eyeDirection=normal(sub(e,u->p)),specular={0};
            for(int h=0;h<4;h++){
                if(h)a->light=add(a->light,mul(power[h],positive(dot(lamp[h],u->n))));
                V halfway=normal(add(eyeDirection,lamp[h]));
                float spec=shine(positive(dot(halfway,u->n)))*g->spec;
                specular=add(specular,mul(reflect[h],spec));
            }
            // OpenGL local-viewer highlights add to the diffuse material.
            V inv=vec(255/g->c.x,255/g->c.y,255/g->c.z);
            a->light=add(a->light,xmul(inv,specular));
        }
        for(int j=g->nt;j<shapes[i+1].nt;j++){
            Triangle f=faces[j];face(g,view[f.a],view[f.b],view[f.c]);
        }
    }
    uint8_t *o=pixels+3*offset;
    for(int p=0;p<width*height;p++){
        uint32_t *v=rgba[p];
        for(int t=0;t<24;t+=8){
            *o++=(((v[0]>>t)&255)+((v[1]>>t)&255)+((v[2]>>t)&255)+((v[3]>>t)&255)+2)>>2;
        }
    }
}
API(render) void render(void){
    skewx=lamp[0].x/lamp[0].z;skewy=lamp[0].y/lamp[0].z;
    memset(shadow,0xBF,sizeof(shadow)); // Below the floor at z = -0.75 m.
    for(int i=0;i<count;i++){
        V p=get(pose+3*i);
        const float *r=pose+3*count+9*i;
        for(int j=shapes[i].nv;j<shapes[i+1].nv;j++){
            Vertex u=vertices[j];
            world[j]=(Vertex){add(p,mt(r,u.p)),mt(r,u.n),u.u,u.v};
        }
        if(p.z<.002f||shapes[i].alpha<1)continue;
        for(int j=shapes[i].nt;j<shapes[i+1].nt;j++){
            Triangle f=faces[j];shadeface(world[f.a].p,world[f.b].p,world[f.c].p);
        }
    }
    camera(1,0);camera(2,NP);camera(3,NP+4096);
}
