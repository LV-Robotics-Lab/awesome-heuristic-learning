// Independent CPU implementation of the ten-view Fashion-MNIST transfer.
// Monochrome input is repeated into all RGB channels in the source. Thus
// the two chrominance planes in every cell are identically zero.
#include <math.h>
#include <stdint.h>
#include <string.h>
#include <wasm_simd128.h>
#include "layout.h"
#define API(name) extern "C" __attribute__((export_name(#name)))
namespace {
constexpr int D=80, K=512, A=K*2*D, F=2*A, N=384, B=16;
constexpr int scales[]={384,304,240,192,152,120,96,76,60,48,36,28,24};
alignas(16) uint8_t dict[dictionary_size],head[linear_size],input[784],views[10][N*N],base[N*N];
struct Params {
  float P[128][D], Q[96][D], L[8][D], off[D], M[K/B][160][B], bias[K], mu[K][D], iv[K][D], ip[K];
} par[2];
float table[8],mean[F],row[F],col[10],scores[10],sumFeatures[F],combined[F],standard[F];
float pyramid[395392],*layers[13],*image;
int n,step,g,d,which;
struct Edge {float dx,dy,ang,mag;};
Edge edges[N*N];
struct Cell {float hist[8],level,spread;};
Cell cells[128*128];
float moments[K][160],mass[K],features[2][A];
uint8_t preview[N*N];
uint16_t winners[10000];
float strength[10000];
float readHalf(const uint8_t *p){
    uint16_t h; memcpy(&h,p,2);
    if((h&0x7c00)==0)return (h&0x8000?-1.f:1.f)*(h&1023)*0x1p-24f;
    uint32_t u=((h&0x8000u)<<16)|(((h&0x7fffu)+0x1c000u)<<13);
    float x;memcpy(&x,&u,4);return x;
}
inline float half(float x){
    uint32_t u;memcpy(&u,&x,4);
    if((u&0x7fffffff)<0x38800000u)return nearbyintf(x*0x1p24f)*0x1p-24f;
    u=(u+4095+((u>>13)&1))&~8191u;
    memcpy(&x,&u,4);return x;
}
inline float square(float v){return v*v;}
inline int clamp(int a,int hi){return a<0?0:a>hi?hi:a;}
inline uint8_t gray(float v){return clamp(int(nearbyintf(v)),255);}
inline int reflect(int k){return k<0?-k:k>=N?2*N-2-k:k;}
void load(Params& p,int P,int Q,int L,int off,int M,int bias,int mu,int iv,int ip){
    for(int i=0;i<128;i++)for(int j=0;j<D;j++)p.P[i][j]=readHalf(dict+P+2*(i*D+j));
    for(int i=0;i<96;i++)for(int j=0;j<D;j++)p.Q[i][j]=readHalf(dict+Q+2*(i*D+j));
    for(int i=0;i<160;i++)for(int j=0;j<K;j++)p.M[j/B][i][j%B]=readHalf(dict+M+2*(i*K+j));
    memcpy(p.L,dict+L,sizeof p.L); memcpy(p.off,dict+off,sizeof p.off);
    memcpy(p.bias,dict+bias,sizeof p.bias); memcpy(p.iv,dict+iv,sizeof p.iv);
    memcpy(p.ip,dict+ip,sizeof p.ip); memcpy(p.mu,dict+mu,sizeof p.mu);
}
void enlarge(uint8_t* output,int margin,float gamma){
    int w=28-margin*2;
    float scale=w/float(N);
    uint8_t colors[256];
    for(int i=0;i<256;i++)colors[i]=gamma==1?i:gray(255*powf(i/255.f,gamma));
    for(int y=0;y<N;y++)for(int x=0;x<N;x++){
        float u=fminf(w-1,fmaxf(0,(x+.5f)*scale-.5f)),v=fminf(w-1,fmaxf(0,(y+.5f)*scale-.5f));
        int i=int(u),j=int(v),r=(i+1<w),b=(j+1<w)*28;
        auto p=input+(j+margin)*28+i+margin;
        float a=p[0]+(u-i)*(p[r]-p[0]),t=p[b]+(u-i)*(p[b+r]-p[b]);
        output[y*N+x]=colors[gray(a+(v-j)*(t-a))];
    }
}
void kernel(int x,float* w){
    float t=(x&31)/32.f,s=1-t;
    w[0]=-.75f*t*s*s;w[1]=(1.25f*t-2.25f)*t*t+1;
    w[2]=(1.25f*s-2.25f)*s*s+1;w[3]=-.75f*t*t*s;
}
void rotate(uint8_t* dst,double angle){
    float c=cos(angle*M_PI/180),s=sin(angle*M_PI/180);
    for(int y=0;y<N;y++)for(int x=0;x<N;x++){
        int u=(int(nearbyintf(1024*c*x))+int(nearbyintf(1024*((1-c+s)*191.5f-s*y)))+16)>>5;
        int v=(int(nearbyintf(1024*s*x))+int(nearbyintf(1024*((1-c-s)*191.5f+c*y)))+16)>>5;
        float a[4],b[4],z=0;kernel(u,a);kernel(v,b);
        for(int j=0;j<4;j++)for(int i=0;i<4;i++)z+=a[i]*b[j]*base[N*reflect((v>>5)+j-1)+reflect((u>>5)+i-1)];
        dst[y*N+x]=gray(z);
    }
}
}
API(buffer) uint8_t* buffer(int i){return i==0?dict:i==1?head:input;}
API(init) void init(){
    load(par[0],at_0_P,at_0_Q,at_0_L,at_0_off,at_0_M,at_0_bias,at_0_mu,at_0_iv,at_0_ip);
    load(par[1],at_1_P,at_1_Q,at_1_L,at_1_off,at_1_M,at_1_bias,at_1_mu,at_1_iv,at_1_ip);
    memcpy(table,head+at_table,sizeof table);memcpy(row,head+at_row,sizeof row);
    memcpy(col,head+at_col,sizeof col);memcpy(mean,head+at_mean,sizeof mean);
}
API(makeViews) uint8_t* makeViews(){
    memset(sumFeatures,0,sizeof sumFeatures);
    enlarge(views[0],0,1);memcpy(views[1],views[0],N*N);
    double angles[]={6,3.5,10};float gamma[]={.9f,1,.78f};
    for(int j=0;j<3;j++){
        enlarge(base,0,gamma[j]);rotate(views[2+2*j],angles[j]);rotate(views[3+2*j],-angles[j]);
    }
    enlarge(views[8],1,.83f);enlarge(views[9],0,.68f);
    return views[0];
}
API(view) void view(int i){
    float *next=pyramid;
    for(int k=0;k<13;k++){
        int size=scales[k];
        layers[k]=next;next+=size*size;
        if(!k){for(int p=0;p<N*N;p++)layers[k][p]=views[i][p];continue;}
        int source=0;for(int m=1;m<k;m++)if(scales[m]==2*size)source=m;
        int width=scales[source];float factor=float(width)/size;
        for(int y=0;y<size;y++)for(int x=0;x<size;x++){
            float u=(x+.5f)*factor-.5f,v=(y+.5f)*factor-.5f;
            int a=int(u),b=int(v);float *q=layers[source]+width*b+a;
            float t=q[0]+(u-a)*(q[1]-q[0]),r=q[width]+(u-a)*(q[width+1]-q[width]);
            layers[k][size*y+x]=t+(v-b)*(r-t);
        }
    }
}
API(begin) void begin(int mode){
    which=mode;memset(moments,0,sizeof moments);memset(mass,0,sizeof mass);
}
API(gradient) uint8_t* gradient(int level,int flip){
    n=scales[level];image=layers[level];step=n<=128?2:4;g=(n-4)/step+1;d=g-12/step;
    for(int y=0;y<n;y++)for(int x=0;x<n;x++){
        int a=flip?n-x-1:x, k=y*n+a;
        float dx=image[k+(a<n-1)]-image[k-(a>0)],dy=image[k+(y<n-1)*n]-image[k-(y>0)*n];
        if(flip)dx=-dx;
        float u=.299f*dx+.587f*dx+.114f*dx,v=.299f*dy+.587f*dy+.114f*dy;
        if(which||dx*dx+dy*dy<=u*u+v*v){dx=u;dy=v;}
        float angle=(dx==0&&dy==0)?0:atan2f(dy,dx)*1.27323954f;
        float mag=sqrtf(dx*dx+dy*dy);
        edges[y*n+x]={dx,dy,angle<0?angle+8:angle,mag};
        preview[y*n+x]=gray(24*sqrtf(mag));
    }
    for(int cy=0;cy<g;cy++)for(int cx=0;cx<g;cx++){
        auto &r=cells[cy*g+cx];r={};
        float luminance[32]={},sq[32]={};
        for(int j=0;j<8;j++)for(int i=0;i<8;i++){
            int x=clamp(cx*step+i-2,n-1),y=clamp(cy*step+j-2,n-1);
            int lane=(j%4)*8+i;
            float w=(4-fabsf(i-3.5f))*(4-fabsf(j-3.5f))/256.f;
            auto e=edges[y*n+x];int lo=int(e.ang);float frac=e.ang-lo;
            r.hist[lo&7]+=e.mag*w*(1-frac);r.hist[(lo+1)&7]+=e.mag*w*frac;
            float gray=image[y*n+(flip?n-1-x:x)];
            luminance[lane]+=gray*w;sq[lane]+=gray*gray*w;
        }
        for(int m=16;m;m/=2)for(int i=0;i<m;i++){luminance[i]+=luminance[i+m];sq[i]+=sq[i+m];}
        r.level=half(luminance[0]);r.spread=half(sqrtf(fmaxf(0,sq[0]-square(luminance[0]))));
    }
    return preview;
}
namespace {
constexpr int maxPatches=94*94;
float z[maxPatches][160],weights[maxPatches],logits[maxPatches][K];
inline void add(float *dst,const float *src,float coeff,int len){
    auto a=wasm_f32x4_splat(coeff);
    for(int i=0;i<len;i+=4)wasm_v128_store(dst+i,wasm_f32x4_add(wasm_v128_load(dst+i),wasm_f32x4_mul(a,wasm_v128_load(src+i))));
}
void encode(int index){
    const auto &p=par[which];int x=index%d,y=index/d,gap=4/step;
    float raw[128],sq=0,one=0;
    alignas(16) float chroma[D]={},shape[D]={},loc[D]={};
    for(int j=0;j<16;j++){
        const auto& c=cells[(y+j/4*gap)*g+x+j%4*gap];
        for(int k=0;k<8;k++){raw[8*j+k]=c.hist[k];sq+=square(c.hist[k]);}
        add(chroma,p.Q[j],c.level,D);add(chroma,p.Q[48+j],c.spread,D);
    }
    float norm=sqrtf(sq);
    for(auto &a:raw){a=fminf(a,norm*.22f);one+=a;}
    float inv=1.f/sqrtf(1+one);
    for(int i=0;i<128;i++)if(raw[i]>0)add(shape,p.P[i],half(sqrtf(raw[i])*inv),D);
    float u=(x*step+8.f)/n-.5f,v=(y*step+8.f)/n-.5f,r=half(sqrtf(u*u+v*v));
    float pos[]={half(u),half(v),half(log2f(n/128.f)),half(logf(1+norm)),r,float(n),1,0};
    for(int j=0;j<8;j++)add(loc,p.L[j],pos[j],D);
    for(int j=0;j<D;j++){
        float a=half(half(shape[j])+half(chroma[j]))+p.off[j]+loc[j];
        a=fmaxf(-7,fminf(7,a));
        z[index][j]=half(a);z[index][j+D]=half(a*a);
    }
    weights[index]=powf(192.f/n,which?.88f:.72f)*(n<=128?.25f:1.f)*expf((which?-6.f:-4.5f)*r*r);
}
// Four patches by sixteen mixture components share every load of the
// quadratic scoring table. Keep all 160 terms in order, rounding only at
// the matrix product boundary as in the mixed-precision implementation.
void project(int count){
    auto& p=par[which];
    for(int b=0;b<K/B;b++)for(int start=0;start<count;start+=4){
        v128_t acc[4][4]={};
        for(int i=0;i<160;i++){
            v128_t m[4];
            for(int j=0;j<4;j++)m[j]=wasm_v128_load(p.M[b][i]+4*j);
            for(int r=0;r<4;r++){
                auto a=wasm_f32x4_splat(z[start+r][i]);
                for(int j=0;j<4;j++)acc[r][j]=wasm_f32x4_add(acc[r][j],wasm_f32x4_mul(a,m[j]));
            }
        }
        for(int r=0;r<4;r++)for(int j=0;j<4;j++)wasm_v128_store(logits[start+r]+b*B+4*j,acc[r][j]);
    }
}
void vote(int index){
    auto& p=par[which];auto q=logits[index];int winner=0;
    for(int j=0;j<K;j++){
        q[j]=(half(q[j])+p.bias[j])*(1.f/1.9f);
        if(q[j]>q[winner])winner=j;
    }
    float sum=0,best=q[winner];
    for(int j=0;j<K;j++){q[j]=expf(q[j]-best);sum+=q[j];}
    float scale=weights[index]/sum;
    winners[index]=winner;strength[index]=1/sum;
    for(int j=0;j<K;j++){
        float t=half(q[j]*scale);
        if(t==0)continue;
        mass[j]+=t;add(moments[j],z[index],t,160);
    }
}
void normalize(float *p,int size,float target=1){
    double norm=0;for(int j=0;j<size;j++)norm+=square(p[j]);
    float gain=target/fmaxf(1e-12f,sqrtf(norm));
    for(int j=0;j<size;j++)p[j]*=gain;
}
}
API(describe) int describe(){
    for(int i=0;i<d*d;i++)encode(i);
    return d;
}
API(assign) uint16_t* assign(){
    project(d*d);
    for(int i=0;i<d*d;i++)vote(i);
    return winners;
}
API(shares) float* shares(){return strength;}
API(fisher) float* fisher(int flip){
    auto& p=par[which];float *vec=features[flip];
    for(int j=0;j<K;j++){
        float *out=vec+160*j;
        for(int k=0;k<D;k++){
            float m=p.mu[j][k],inv=p.iv[j][k],a=moments[j][k]-m*mass[j];
            float b=moments[j][k+D]-m*(2*a+m*mass[j]);
            out[k]=a*inv*p.ip[j];out[k+D]=(b*square(inv)-mass[j])*.70710678f*p.ip[j];
        }
        float norm=0;
        for(int k=0;k<160;k++){
            auto& a=out[k];if(a)a=copysignf(powf(fmaxf(1.e-12f,fabsf(a)),which?.63f:.62f),a);
            norm+=a*a;
        }
        float gain=powf(fmaxf(.01f,norm),which?-.43f:-.425f);
        for(int k=0;k<160;k++)out[k]*=gain;
    }
    normalize(vec,A);return vec;
}
API(pair) float* pair(){
    auto dest=combined+A*which;
    for(int i=0;i<A;i++)dest[i]=features[0][i]+features[1][i];
    normalize(dest,A,.70710678f);return dest;
}
API(accumulate) void accumulate(){
    for(int i=0;i<F;i++)sumFeatures[i]+=combined[i];
}
API(center) float* center(){
    normalize(sumFeatures,F);
    for(int i=0;i<F;i++)standard[i]=(sumFeatures[i]-mean[i])*row[i];
    return standard;
}
API(classify) float* classify(){
    for(int j=0;j<10;j++){
        auto p=head+at_q+j*(F/8)*3;
        float groups[256]={};
        for(int i=0;i<F/8;i++){
            unsigned bits=p[3*i]|(p[3*i+1]<<8)|(p[3*i+2]<<16);
            for(int k=0;k<8;k++)groups[i%256]+=table[(bits>>(3*k))&7]*standard[i*8+k];
        }
        float result=0;
        for(float g:groups)result+=g;
        scores[j]=result*col[j];
    }
    return scores;
}
