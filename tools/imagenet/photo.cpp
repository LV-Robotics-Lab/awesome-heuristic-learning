// Independent CPU/WebAssembly implementation of the released 6.3 ImageNet
// inference equations. See README for the PyTorch reference and comparisons.
// All axes below are row-major. One instance processes one image at a time.
#include <math.h>
#include <stdint.h>
#include <string.h>
#include <wasm_simd128.h>
#include "layout.h"
#define API(name) extern "C" __attribute__((export_name(#name)))

namespace {
constexpr int sizes[]={480,384,288,204,144,102,72,51,36};
constexpr int words=992, stride=241, dim=words*stride;
constexpr int pixels=720*480, cells=92000, block=32;

inline float clip(float x,float a,float b){return x<a?a:x>b?b:x;}

// Round binary32 to the nearest binary16 with ties to even and leave the exact
// result in a float register. Subnormals have a constant step of 2^-24.
inline float half(float x){
    uint32_t a;
    memcpy(&a,&x,4);
    const uint32_t exp=a&0x7f800000;
    if(exp<0x38800000)return nearbyintf(x*16777216.f)*(1.f/16777216.f);
    if(exp>=0x47800000)return copysignf(INFINITY,x);
    a=(a+4095+((a>>13)&1))&~8191u;
    memcpy(&x,&a,4);
    return x;
}
alignas(64) float f16[65536];
alignas(64) float pc[128*64],spc[128*40],coef[142*words];
float levels[256*256][2];
void expand_operators(){
    for(int i=0;i<65536;i++){
        int e=(i>>10)&31;
        float m=(i&1023)/1024.f;
        float val=e==0?m/16384.f:e==31?INFINITY:ldexpf(m+1,e-15);
        f16[i]=i&32768?-val:val;
    }
    for(int i=0;i<128*62;i++)pc[(i/62)*64+i%62]=f16[features::pc[i]];
    for(int i=0;i<128*40;i++)spc[i]=f16[features::spc[i]];
    for(int i=0;i<142*words;i++)coef[i]=f16[features::coef[i]];
    for(int i=0;i<256;i++)for(int j=0;j<256;j++){
        const float s=half(half(half(i/80.f)*j)/48.f);
        levels[i*256+j][0]=half(.5f*s);
        levels[i*256+j][1]=half(1.5f*s);
    }
}

struct Kernel {
    int first,last;
    float tap[34];
};
struct Axis {
    Kernel data[720];
    void make(int src,int dst,float width,float start=0){
        // All scales, including the five-tap smoother, use a normalized tent.
        for(int i=0;i<dst;i++){
            float p=(i+.5f)*(width==2.25f?1.f:width)+start;
            Kernel &k=data[i];
            k.first=int(fmaxf(0,floorf(p-width)));
            k.last=int(fminf(src,ceilf(p+width)));
            float sum=0;
            for(int v=k.first;v<k.last;v++){
                float distance=fabsf(p-(v+.5f));
                float z=width==2.25f?width-distance:1-distance/width;
                if(z<0)z=0;
                k.tap[v-k.first]=z;
                sum+=z;
            }
            for(int j=0;j<k.last-k.first;++j)k.tap[j]=half(k.tap[j]/sum);
        }
    }
};
Axis horiz,vert;
alignas(64) uint8_t rgb[pixels*3];
alignas(64) float x[pixels*3],scratch[pixels*4],feature[pixels*11];
alignas(64) float bins[cells*11],smooth[cells*8];
float small[160*240*8];
struct Scale {
    int begin,h,w,m;
    int count() const {return (h-3)*(w-3);}
};
Scale layers[9];
int h0,w0,used,npatch;
double sumColor[3];
float avg[3];
template<int c>
void resample(const float *src,int h,int w,int dh,int dw,double width,float *out){
    vert.make(h,dh,width,width==2.25f?0:(h-dh*width)*.5f);
    horiz.make(w,dw,width,width==2.25f?0:(w-dw*width)*.5f);
    for(int i=0;i<dh;i++){
        const Kernel &k=vert.data[i];
        float *row=scratch+i*w*c;
        memset(row,0,sizeof(float)*w*c);
        for(int j=k.first;j<k.last;j++){
            const float a=k.tap[j-k.first];
            const float *p=src+j*w*c;
            for(int v=0;v<w*c;++v)row[v]+=a*p[v];
        }
        for(int v=0;v<w*c;++v)row[v]=half(row[v]);
        for(int j=0;j<dw;j++){
            const Kernel &s=horiz.data[j];
            float values[c]={};
            for(int v=s.first;v<s.last;v++)
                for(int u=0;u<c;u++)values[u]+=row[c*v+u]*s.tap[v-s.first];
            for(int u=0;u<c;u++)out[(i*dw+j)*c+u]=half(values[u]);
        }
    }
}
void directions(int h,int w){
    auto mean=[](int j){
        const float *v=x+3*j;
        return half((v[0]+v[1]+v[2])/3.f);
    };
    for(int i=0;i<h;i++)for(int j=0;j<w;j++){
        int p=i*w+j;
        float dx=j==0||j==w-1?0:mean(p+1)-mean(p-1);
        float dy=i==0||i==h-1?0:mean(p+w)-mean(p-w);
        float mag=sqrtf(dx*dx+dy*dy);
        float pos=atan2f(dy,dx)*float(4/M_PI)+8.f;
        float right=(pos-int(pos))*mag;
        float *cell=feature+p*11;
        memset(cell,0,8*sizeof(float));
        cell[int(pos)%8]=half(mag-right);
        cell[(int(pos)+1)%8]=half(right);
        for(int c=0;c<3;c++)cell[8+c]=x[p*3+c];
    }
}
// Four 2 x 2 quadrants of a 4 x 4 patch in brightness and color differences.
void colors(const Scale &s,int r,int c,float (&out)[4][3]){
    for(int q=0;q<4;q++){
        const int p=s.begin+(r+2*(q/2))*s.w+c+2*(q%2);
        float rgb3[3];
        for(int j=0;j<3;j++){
            const float *v=bins+11*p+8+j;
            rgb3[j]=(v[0]+v[11]+v[s.w*11]+v[(s.w+1)*11])*.25f;
        }
        const float a=rgb3[0],b=rgb3[1],d=rgb3[2];
        out[q][0]=(a+b+d)/3.f;
        out[q][1]=2*(a-b);
        out[q][2]=1.5f*(.5f*(a+b)-d);
    }
}
void gather(int level){
    int n=sizes[level],h=n*h0/480/3,w=n*w0/480/3;
    auto &s=layers[level];
    s={used,h,w,n};
    if(level==0&&h*3==h0&&w*3==w0){
        for(int i=0;i<h0*w0*3;i++)x[i]=rgb[i];
    }else{
        // Features overwrite the first-scale scratch, so restore the source.
        for(int i=0;i<h0*w0*3;i++)feature[i]=rgb[i];
        resample<3>(feature,h0,w0,h*3,w*3,480./n,x);
    }
    directions(h*3,w*3);
    resample<11>(feature,h*3,w*3,h,w,3,bins+used*11);
    for(int i=0;i<w*h;i++)for(int j=0;j<8;j++)
        small[8*i+j]=bins[(used+i)*11+j];
    resample<8>(small,h,w,h,w,2.25f,smooth+used*8);
    for(int r=0;r<h-3;r++)for(int c=0;c<w-3;c++){
        float a[4][3];
        colors(s,r,c,a);
        for(int j=0;j<3;j++)
            sumColor[j]+=(a[0][j]+a[1][j]+a[2][j]+a[3][j])*.25f;
    }
    used+=h*w;
    npatch+=s.count();
    if(level==8)for(int j=0;j<3;j++)avg[j]=float(sumColor[j]/npatch);
}


// Process a small group of patches at a time. The reduction axis stays in the
// original order. A full image-by-vocabulary matrix would be too big on mobile.
using Vec=v128_t;
inline Vec madd(Vec c,Vec a,Vec b){return wasm_f32x4_add(c,wasm_f32x4_mul(a,b));}
template<int K,int N>
void multiply(const float *a,const float *b,float *out,int rows){
    for(int ii=0;ii<rows;ii+=4)
        for(int j=0;j<N;j+=8){
            Vec c0=wasm_f32x4_splat(0),c1=c0,c2=c0,c3=c0,c4=c0,c5=c0,c6=c0,c7=c0;
            const float *x=a+ii*K,*y=b+j;
            for(int k=0;k<K;k++){
                Vec p=wasm_v128_load(y),q=wasm_v128_load(y+4);
                Vec r=wasm_f32x4_splat(x[k]);
                c0=madd(c0,p,r);c1=madd(c1,q,r);
                r=wasm_f32x4_splat(x[K+k]);
                c2=madd(c2,p,r);c3=madd(c3,q,r);
                r=wasm_f32x4_splat(x[2*K+k]);
                c4=madd(c4,p,r);c5=madd(c5,q,r);
                r=wasm_f32x4_splat(x[3*K+k]);
                c6=madd(c6,p,r);c7=madd(c7,q,r);
                y+=N;
            }
            float *z=out+ii*N+j;
            wasm_v128_store(z,c0);wasm_v128_store(z+4,c1);
            wasm_v128_store(z+N,c2);wasm_v128_store(z+N+4,c3);
            wasm_v128_store(z+2*N,c4);wasm_v128_store(z+2*N+4,c5);
            wasm_v128_store(z+3*N,c6);wasm_v128_store(z+3*N+4,c7);
        }
}
alignas(64) float closeH[block][128],wideH[block][128],marks[block][18];
alignas(64) float closeP[block][64],wideP[block][40];
alignas(64) float router[block][142],logits[block][words],delta[block][240],focus[block];
struct Stats {
    float values[240];
    float mass;
};
alignas(64) Stats stats[2][words];
float signature[dim],query[dim],energy[words];
struct Match {float confidence;int word;};
Match matches[cells];

inline int bound(int x,int n){return x<0?0:x>=n?n-1:x;}
void patch(int i,int side,const Scale &s,int r,int c){
    float sum=32,wideSum=32;
    int a=0;
    for(int h=0;h<4;h++)for(int w=0;w<4;w++){
        int u=side?3-w:w;
        const float *near=bins+(s.begin+(r+h)*s.w+c+u)*11;
        const float *far=smooth+(s.begin+bound(r+3*h-3,s.h)*s.w+bound(c+3*u-3,s.w))*8;
        for(int b=0;b<8;b++){
            int j=side?(12-b)%8:b;
            closeH[i][a]=near[j];
            wideH[i][a]=far[j];
            sum+=near[j];
            wideSum+=far[j];
            a++;
        }
    }
    for(int j=0;j<128;j++){
        closeH[i][j]=half(sqrtf(closeH[i][j]/sum));
        wideH[i][j]=half(sqrtf(wideH[i][j]/wideSum));
    }
    float col[4][3];
    colors(s,r,c,col);
    auto &v=marks[i];
    for(int j=0;j<3;j++){
        float a=col[side][j],b=col[1-side][j],d=col[2+side][j],f=col[3-side][j];
        float m=(a+b+d+f)*.25f;
        v[j]=m/50;
        v[3+j]=(a+b-d-f)/48;
        v[6+j]=(a-b+d-f)/48;
        v[9+j]=(a-b-d+f)/48;
        v[12+j]=(m-avg[j])/50;
    }
    float pos=fabsf((c+2.f)/s.w-.5f)*2-.25f;
    float y=(r+2.f)/s.h-.5f;
    v[15]=pos*4;v[16]=y*4;v[17]=log2f(s.m/144.f);
    float strength=1.6f-2*fmaxf(pos*.5f+.125f,fabsf(y));
    focus[i]=strength*strength;
}
void encode(int n){
    multiply<128,64>(closeH[0],pc,closeP[0],n);
    multiply<128,40>(wideH[0],spc,wideP[0],n);
    for(int i=0;i<n;i++){
        float raw[120];
        for(int j=0;j<62;j++)raw[j]=half(closeP[i][j])+features::pcbias[j];
        for(int j=0;j<18;j++)raw[62+j]=(marks[i][j]-features::offset[j])*features::scale[j];
        for(int j=0;j<40;j++)raw[80+j]=half(wideP[i][j])+features::spcbias[j];
        for(int j=0;j<120;j++){
            float x=clip(raw[j],-4,4);
            delta[i][j]=half(x);
            delta[i][120+j]=half(x*x);
        }
        for(int j=0;j<71;j++){
            int d=features::select[j];
            router[i][j]=delta[i][d];
            router[i][71+j]=delta[i][120+d];
        }
    }
    multiply<142,words>(router[0],coef,logits[0],n);
}
void mix(int side,int i,Match &best){
    float *v=logits[i],peak=-INFINITY;
    int nearest=0;
    for(int j=0;j<words;j++){
        v[j]=half(v[j])+features::bias[j];
        if(v[j]>peak){peak=v[j];nearest=j;}
    }
    float sum=0;
    for(int j=0;j<words;j++){
        float d=v[j]-peak;
        v[j]=d < -104.f ? 0 : expf(d);
        sum+=v[j];
    }
    // Read only by the viewer, which snapshots each batch before the next call.
    // Store the mirrored descriptor's actual match on pass two as well.
    best={1.f/sum,nearest};
    for(int j=0;j<words;j++){
        const float w=half((v[j]/sum)*focus[i]);
        if(w==0)continue;
        auto &a=stats[side][j];
        a.mass+=w;
        const Vec weight=wasm_f32x4_splat(w);
        for(int k=0;k<240;k+=4){
            Vec x=wasm_v128_load(delta[i]+k),z=wasm_v128_load(a.values+k);
            wasm_v128_store(a.values+k,madd(z,x,weight));
        }
    }
}
void process(int side,int level,int lo,int hi){
    const auto &s=layers[level];
    for(int start=lo;start<hi;start+=block){
        int n=hi-start>=block?block:hi-start;
        for(int i=0;i<n;i++)patch(i,side,s,(start+i)/(s.w-3),(start+i)%(s.w-3));
        encode(n);
        for(int i=0;i<n;i++)mix(side,i,matches[s.begin+start+i]);
    }
}
float norm(const float *v,int n){
    double sum=0;
    for(int i=0;i<n;i++)sum+=v[i]*v[i];
    return sqrtf(float(sum));
}
void pool(){
    for(int w=0;w<words;w++){
        float *v=signature+w*stride;
        const float prior=features::prior[w],scale=sqrtf(prior);
        for(int side=0;side<2;side++){
            const auto &a=stats[side][w];
            float mass=a.mass;
            v[0]+=(mass-npatch*prior)/scale;
            for(int i=0;i<120;i++){
                int j=w*120+i;
                float mu=features::mu[j],inv=features::inv[j],sigma=1.f/inv;
                float m=a.values[i],s=a.values[i+120];
                float d=(m-mu*mass)*inv;
                float variance=(s-2*m*mu+mass*(mu*mu-sigma*sigma))*(inv*inv);
                v[i+1]+=d/scale;
                v[i+121]+=(.707107f*variance)/scale;
            }
        }
        for(int j=0;j<stride;j++)v[j]=copysignf(sqrtf(fabsf(v[j])),v[j]);
        energy[w]=norm(v,stride);
        float scaleWord=sqrtf(fmaxf(energy[w],1e-6f));
        for(int j=0;j<stride;j++)v[j]/=scaleWord;
    }
    float length=fmaxf(1e-8f,norm(signature,dim));
    for(int i=0;i<dim;i++){
        float q=nearbyintf((signature[i]/length)*(16*sqrtf(float(dim))));
        signature[i]=clip(q,-127,127);
    }
}
void center(){
    for(int i=0;i<dim;i++)query[i]=signature[i]-f16[head::center[i]];
    const float length=fmaxf(1e-8f,norm(query,dim));
    for(int i=0;i<dim;i++)query[i]=half(query[i]/length);
}


// Expand one class at a time. The 1- and 2-bit values are stored in bit
// planes, not packed as consecutive low bits of a single feature.
float raw[1000],base[1000],finalScore[1000],adjust[1000];
int order[1000],pre[25];
float sortedQuery[dim];
int stepIndex[dim];
void regroup(){
    for(int w=0;w<words;w++)for(int j=0;j<stride;j++){
        int k=j<64?head::low[j]:head::hi[j-64];
        sortedQuery[w*stride+j]=query[w*stride+k];
        stepIndex[w*stride+j]=head::step[w*stride+k];
    }
}
float dot(int label){
    const uint8_t *one=head::one+label*7936,*two=head::two+label*43896;
    const uint8_t *scale=head::scale+label*words;
    double total=0;
    for(int w=0;w<words;w++){
        const float *q=sortedQuery+w*stride;
        const int *step=stepIndex+w*stride;
        const auto *table=levels+256*scale[w];
        float sum=0;
        for(int j=0;j<64;j++){
            int p=w*64+j;
            int bit=(one[p%7936]>>(p/7936))&1;
            float u=table[step[j]][0];
            sum+=q[j]*(bit?u:-u);
        }
        for(int j=0;j<177;j++){
            int p=w*177+j;
            int bits=(two[p%43896]>>(2*(p/43896)))&3;
            float u=table[step[j+64]][bits==0||bits==3];
            sum+=q[j+64]*(bits>=2?u:-u);
        }
        total+=sum;
    }
    return float(total)*head::gain[label];
}
void top(const float *values){
    for(int j=0;j<1000;j++){
        int pos=j;
        while(pos>0 && values[order[pos-1]]<values[j]){
            order[pos]=order[pos-1];
            pos--;
        }
        order[pos]=j;
    }
}
void standardize(){
    double sum=0,sq=0;
    for(float v:raw){sum+=v;sq+=v*v;}
    float sd=float(sqrt((sq-sum*sum/1000)/999.));
    for(int i=0;i<1000;i++)base[i]=raw[i]/sd;
    top(base);
    memcpy(pre,order,sizeof(pre));
}
void rank(){
    for(int i=0;i<1000;i++)finalScore[i]=base[i]-head::freq[i];
    for(int label:pre){
        float projections[32]={};
        double linear=0;
        const auto *weights=head::linear+512*label;
        const auto *quad=head::quads+8192*label;
        for(int k=0;k<512;k++){
            float x=clip(base[head::other[label*512+k]],-2.f,4.f);
            linear+=x*f16[weights[k]];
            for(int j=0;j<32;j++){
                int idx=32*k+j;
                const float coeff=((quad[idx%8192]>>(4*(idx/8192)))&15)-7.5f;
                projections[j]+=x*coeff;
            }
        }
        double score=float(linear)+head::offset[label];
        for(int j=0;j<32;j++)
            score+=projections[j]*projections[j]*head::coeff[32*label+j];
        adjust[label]=.25f*clip(float(score),-10,10);
        finalScore[label]+=adjust[label];
    }
    top(finalScore);
}
}
API(weights) uint8_t *weights(){return model;}
API(input) uint8_t *input(){return rgb;}
API(unpack) void unpack(){expand_operators();}
API(reset) int reset(int h,int w){
    if((h!=480&&w!=480)||w<480||h<480||w>720||h>720||h%80||w%80)return 0;
    h0=h;w0=w;
    npatch=0;used=0;
    memset(sumColor,0,sizeof(sumColor));
    memset(stats,0,sizeof(stats));
    memset(signature,0,sizeof(signature));
    memset(adjust,0,sizeof(adjust));
    return 1;
}
API(scale) int scale(int n){if(n<0||n>=9)return -1;gather(n);return layers[n].count();}
API(histogram) const float *histogram(int n){return bins+layers[n].begin*11;}
API(assign) int assign(int side,int level,int begin,int end){
    if(level<0||level>=9||side<0||side>1||begin<0||end<begin||end>layers[level].count())return 0;
    process(side,level,begin,end);
    return 1;
}
API(matches) const Match *matches_at(int n){return matches+layers[n].begin;}
API(pool) float *encode(){pool();return signature;}
API(center) const float *image_query(){center();regroup();return query;}
API(energy) const float *magnitudes(){return energy;}
API(score) int score(int begin,int end){
    if(begin<0||end<begin||end>1000)return 0;
    for(int i=begin;i<end;i++)raw[i]=dot(i);
    return 1;
}
API(standardize) int *first(){standardize();return pre;}
API(rerank) int *last(){rank();return order;}
API(raw) const float *initial(){return raw;}
API(base) const float *normalized(){return base;}
API(adjust) const float *additive(){return adjust;}
API(final) const float *scores(){return finalScore;}


// Inspect a single visual word without changing any predictor state.
// The first 64 columns use one bit. The next 177 use two. Report the
// on-disk byte, the exact shift, the half-rounded value and q's contribution.
// Integer file offsets stay in uint32_t so that high bits are never lost.
namespace {
struct Term {
    uint32_t feature,offset,shift,code,step;
    float x,center,q,weight,contribution;
};
struct Word {
    float gain,raw,base,correction,frequency,finalScore,contribution;
    uint32_t scale;
    Term terms[stride];
};
static_assert(sizeof(Word)==32+40*stride);
Word detail;
}
API(inspect) const Word *inspect_word(int label,int word){
    if(label<0||label>=1000||word<0||word>=words)return nullptr;
    auto &d=detail;
    d.gain=head::gain[label];
    d.raw=raw[label];d.base=base[label];d.correction=adjust[label];
    d.frequency=head::freq[label];d.finalScore=finalScore[label];
    d.scale=head::scale[label*words+word];
    float sum=0;
    for(int j=0;j<stride;j++){
        auto &v=d.terms[j];
        const bool narrow=j<64;
        const int p=narrow?64*word+j:177*word+j-64;
        const int width=narrow?7936:43896;
        const uint8_t *byte=(narrow?head::one:head::two)+width*label+p%width;
        v.feature=narrow?head::low[j]:head::hi[j-64];
        v.offset=uint32_t(byte-model);
        v.shift=(narrow?1:2)*(p/width);
        v.code=(*byte>>v.shift)&(narrow?1:3);
        const int k=word*stride+v.feature;
        v.x=signature[k];v.center=f16[head::center[k]];v.q=query[k];
        v.step=head::step[k];
        const float *table=levels[256*d.scale+v.step];
        v.weight=table[!narrow&&(v.code==0||v.code==3)]*(v.code>=(narrow?1:2)?1.f:-1.f);
        v.contribution=v.q*v.weight;
        sum+=v.contribution;
    }
    d.contribution=sum;
    return &detail;
}
