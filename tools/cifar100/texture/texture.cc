// Browser implementation of the CIFAR-100 texture encoder in Jiayi Weng's
// pairs.s. Use -ffp-contract=off. Only the explicit fused operations round once.
#include "sqrt14.h"
using byte = unsigned char;
using u32 = unsigned;
using v4 = float __attribute__((vector_size(16)));

namespace {
constexpr int Pixels=1024, Q=256, MaxH=256, Size=MaxH*MaxH;
alignas(64) byte photo[3*Pixels];
alignas(64) float light[Pixels], paint[8][Pixels], pooled[8][Pixels];
alignas(64) float features[MaxH*Q], graph[Size], memory[Size], product[Size];
alignas(64) float left[MaxH*Q], right[MaxH*Q], signals[2][Size/4];
signed char credits[2][Size/4];
int h;

// Positive normal inputs only. Interpolate the 32 segments in each of
// [1,2) and [2,4), dropping the low significand bits just as VRSQRT14PS does.
inline float invsqrt(float x) {
  u32 bits=__builtin_bit_cast(u32,x);
  int e=int(bits>>23)-127, frac=bits&0x7fffff;
  int parity=e&1, j=frac>>18, a=j*4+2*parity;
  int dx=(frac>>8)-(j*1024+512);
  int mantissa=(!frac&&!parity)?131072:((coeff[a+1]*128-coeff[a]*dx)>>9);
  u32 scale=(127-17-(e>>1))<<23;
  return float(mantissa)*__builtin_bit_cast(float,scale);
}
inline float fused(float a,float b,float c) {
#ifdef __wasm__
  return float(double(a)*double(b)+double(c));
#else
  return __builtin_fmaf(a,b,c);
#endif
}
inline float bf16(float x) {
  u32 b=__builtin_bit_cast(u32,x);
  b=(b+0x7fff+((b>>16)&1))&0xffff0000;
  return __builtin_bit_cast(float,b);
}
inline int offset(int index,int width) {
  int tile=index>>8;
  return ((tile/(width/16))*16+((index>>4)&15))*width+
    (tile%(width/16))*16+(index&15);
}
template<bool tiled> float normalize(float* a,int length) {
  float sums[16]={};
  for(int i=0;i<length;i+=16) {
    const int p=tiled?offset(i,h):i;
    for(int k=0;k<16;k++) sums[k]=fused(a[p+k],a[p+k],sums[k]);
  }
  for(int k=0;k<8;k++) sums[k]+=sums[k+8];
  for(int k=0;k<4;k++) sums[k]+=sums[k+4];
  const float sq=(sums[0]+sums[1])+(sums[2]+sums[3]);
  const float m=invsqrt(sq<1.e-8f?1.e-8f:sq);
  for(int k=0;k<length;k++) a[k]*=m;
  return m;
}

// Pack the same 32 BF16 numbers per row as TDPBF16PS. Each pair
// contributes to separate even and odd sums before updating the destination.
// BF16 x BF16 products in this range are exactly representable in float32.
void overlap(const float* a,int width) {
  for(int i=0;i<h;i++) for(int k=0;k<width;k++) {
    float v=bf16(a[i*width+k]);
    left[i*width+k]=right[k*h+i]=v;
  }
  for(int i=0;i<h;i+=4) for(int j=i;j<h;j+=4) {
    v4 sum[4]={};
    for(int start=0;start<width;start+=32) {
      v4 even[4]={},odd[4]={};
      for(int k=start;k<start+32;k+=2) {
        v4 b,d;
        __builtin_memcpy(&b,&right[k*h+j],16);
        __builtin_memcpy(&d,&right[(k+1)*h+j],16);
        for(int r=0;r<4;r++) {
          const float* l=&left[(i+r)*width+k];
          even[r]+=l[0]*b;
          odd[r]+=l[1]*d;
        }
      }
      for(int r=0;r<4;r++) sum[r]+=even[r]+odd[r];
    }
    for(int r=0;r<4;r++) {
      __builtin_memcpy(product+(i+r)*h+j,&sum[r],16);
      if(i!=j) for(int k=0;k<4;k++) product[(j+k)*h+i+r]=sum[r][k];
    }
  }
}

void edges(int radius) {
  constexpr int step[4]={1,32,33,31};
  for(int c=0;c<4;c++) {
    const int delta=radius*step[c];
    for(int i=delta;i<Pixels-delta;i++) {
      const float a=light[i+delta], b=light[i-delta];
      const float d=a-b, e=a+b-2*light[i];
      paint[3+c][i]=__builtin_sqrtf(fused(e,e,d*d));
    }
  }
  // All sampled patches use the valid interior of the 3x3 forward box.
  for(int c=0;c<8;c++) {
    float tmp[Pixels];
    for(int i=0;i<Pixels-2;i++) tmp[i]=paint[c][i]+paint[c][i+1]+paint[c][i+2];
    for(int i=0;i<Pixels-66;i++) pooled[c][i]=tmp[i]+tmp[i+32]+tmp[i+64];
  }
  for(int i=0;i<Pixels-66;i++) {
    float t=0;
    for(int c=3;c<7;c++) t+=pooled[c][i];
    for(int c=3;c<7;c++) pooled[c][i]+=t*-.20f;
  }
}

void assemble(int radius,int spacing,int mirror) {
  int where[16];
  for(int i=0;i<16;i++) where[i]=radius+(i*(29-3*spacing-2*radius)+7)/15;
  for(int p=0;p<Q;p++) {
    int y=where[p/16], x=where[p%16];
    float sq=1.e-8f;
    for(int plane=0;plane<8;plane++) {
      int channel=mirror&&(plane==5||plane==6)?11-plane:plane;
      float sum=0;
      float* row=features+plane*16*Q+p;
      for(int c=0;c<16;c++) {
        int col=x+(c%4)*spacing;
        int i=(y+(c/4)*spacing)*32+(mirror?29-col:col);
        row[c*Q]=pooled[channel][i];
        sum+=row[c*Q];
      }
      for(int c=0;c<16;c++) {
        float& t=row[c*Q];
        t+=sum*-.05f;
        sq=fused(t,t,sq);
      }
    }
    const float scale=invsqrt(sq);
    for(int r=0;r<128;r++) {
      float v=features[r*Q+p]*=scale;
      if(h==256) features[(r+128)*Q+p]=(v*v)*5.4f;
    }
  }
}
} // namespace
extern "C" {
byte* pixels(){return photo;}
signed char* values(int spread){return credits[spread];}

float dye(int size) {
  h=size;
  for(int i=0;i<Pixels;i++) {
    const int r=photo[i],g=photo[1024+i],b=photo[2048+i];
    const int x=2*(i%32)-31,y=2*(i/32)-31;
    light[i]=(r+2*g+b)*.25f-128;
    paint[0][i]=.36f*light[i];
    paint[1][i]=r-g;
    paint[2][i]=b-g;
    paint[7][i]=(x*x+y*y-640)*.05f;
  }
  for(int i=0;i<h*h/4;i++) signals[0][i]=signals[1][i]=0;
  return light[16*32+16];
}
float sample(int mirror,int perspective) {
  if(!perspective) for(int i=0;i<h*h;i++) graph[i]=memory[i]=0;
  const int radius=perspective==2?2:1,spacing=2*(perspective+1);
  edges(radius);
  assemble(radius,spacing,mirror);
  return features[0];
}
float accumulate(){
  overlap(features,Q);
  for(int i=0;i<h*h;i++) graph[i]+=product[i];
  return graph[0];
}
float unit(){return normalize<true>(graph,h*h);}
float refine(){
  overlap(graph,h);
  for(int i=0;i<h*h;i++) {
    memory[i]=(graph[i]+memory[i])*1.25f;
    graph[i]=fused(graph[i],3.f,-product[i]);
  }
  return graph[0];
}
int position(int spread,int i) {
  if(!spread) return (i/8)*32+2*(i%8)+1;
  u32 state=0;
  for(int k=0;k<=i;k++) state=state*1664525+1013904223;
  return state&(h*h-1);
}
float selectClues(int spread) {
  u32 state=0;
  for(int k=0;k<h*h/4;k++) {
    state=state*1664525+1013904223;
    int j=spread?int(state&(h*h-1)):position(0,k);
    int idx=offset(j,h);
    signals[spread][k]+=graph[idx]+memory[idx];
  }
  return signals[spread][0];
}
float quantize(int spread) {
  int n=h*h/4;
  float scale=normalize<false>(signals[spread],n);
  for(int i=0;i<n;i++) {
    int credit=int(__builtin_nearbyintf(signals[spread][i]*(4*h)));
    credits[spread][i]=credit<-127?-127:(credit>127?127:credit);
  }
  return scale;
}
}
