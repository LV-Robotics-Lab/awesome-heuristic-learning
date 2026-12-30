// Portable inference for Jiayi Weng's CIFAR-100 "rules" model.
// Each export computes one stage. The browser can suspend after any stage.
#include "matrix.h"
#include "sqrt14.h"  // Same Intel RSQRT14 coefficients and notices as ../texture

namespace {
using namespace matrix;
using byte = unsigned char;
using bf = unsigned short;
constexpr int H=544, K=224, F=H*H/4, P=736;
constexpr int sizes[5]={32,46,64,90,126};
alignas(64) byte photo[3072];
alignas(64) bf projections[4][K*256];
alignas(64) quad basis[K*256/4];
alignas(64) quad input[32*32], field[64*64], image[126*126];
alignas(64) quad bank[64][8], edges[61][61][4], pooled[30][30][4];
alignas(64) quad patches[P*64], prepared[H*P/4], descriptors[H*P/4];
alignas(64) quad gram[F], work[F], history[F], features[F/4], aggregate[F/4];
alignas(64) float facts[4][F];
int side, places;

// Inputs are positive and normal. See the two interval families in the
// companion texture encoder. The estimate keeps 17 bits of significand.
inline float reciprocalRoot(float x){
  u32 v=__builtin_bit_cast(u32,x);
  int e=int(v>>23)-127;
  int m=v&0x7fffff, j=m>>18;
  const int b=4*j+2*(e&1), dx=(m>>8)-j*1024-512;
  int t=((coeff[b+1]<<7)-coeff[b]*dx)>>9;
  if(!m && !(e&1)) t=131072;
  return float(t)*__builtin_bit_cast(float,u32(110-(e>>1))<<23);
}
inline float root(float x){return __builtin_sqrtf(x);}
inline float maximum(float a,float b){return a>b?a:b;}
inline float mac(float a,float b,float c){
#ifdef __wasm__
  return float(double(a)*double(b)+double(c));
#else
  return __builtin_fmaf(a,b,c);
#endif
}
inline quad multiplyAdd(quad a,quad b,quad c){
  quad q;
  for(int i=0;i<4;i++)q[i]=mac(a[i],b[i],c[i]);
  return q;
}
inline quad maximum(quad a,quad b){
#ifdef __wasm__
  return (quad)wasm_f32x4_pmax((v128_t)a,(v128_t)b);
#else
  return (a>b)?a:b;
#endif
}

inline float unit(quad* data,int len){
  quad lanes[4]={};
  for(int i=0;i<len;i+=4)
    for(int k=0;k<4;k++) lanes[k]+=data[i+k]*data[i+k];
  const quad s=(lanes[0]+lanes[2])+(lanes[1]+lanes[3]);
  const float sum=(s[0]+s[2])+(s[1]+s[3]);
  const float f=reciprocalRoot(sum+1.e-10f);
  for(int i=0;i<len;i++)data[i]*=f;
  return f;
}

// Convert the left operand of upstream's 32×32 tile format only once per
// material. Four neighboring PCA filters form one vector in this layout.
void loadBasis(int ink){
  const bf* src=projections[ink];
  for(int r=0;r<K;r+=4)for(int c=0;c<256;c++){
    const int at=((r/32)*8+c/32)*1024+32*(r%32)+(c%32);
    bits b;
    for(int k=0;k<4;k++) b[k]=u32(src[at+32*k])<<16;
    basis[(r/4)*256+c]=__builtin_bit_cast(quad,b);
  }
}

void canvas(int ink){
  for(int i=0;i<1024;i++){
    quad rgb={float(photo[i]),float(photo[1024+i]),float(photo[2048+i]),0};
    input[i]=multiplyAdd(rgb,quad{}+(1.f/255),quad{}-.5f);
  }
  for(int y=0;y<32;y++)for(int x=0;x<32;x++){
    quad c=input[32*y+x];
    if(ink==1)c=multiplyAdd(c,quad{}+3.f,quad{}-(2.f/3)*(c[0]+c[1]+c[2]));
    if(ink==2){
      quad around={};
      for(int r=y-1;r<=y+1;r++)for(int s=x-1;s<=x+1;s++)
        if(unsigned(r)<32&&unsigned(s)<32)around+=input[32*r+s];
      c=multiplyAdd(around,quad{}-(1.f/9),c);
    }
    if(ink==3){
      quad v=c+.6f;
      for(int k=0;k<4;k++)v[k]=root(root(v[k]));
      v=(v-1.f)/(v+1.f);
      quad u=v*v;
      quad b=multiplyAdd(u,quad{}+.2f,quad{}+(1.f/3));
      c=(v*3.6f)*multiplyAdd(b,u,quad{}+1.f);
    }
    field[(16+y)*64+16+x]=c;
  }
  auto flip=[](int i){return i<16?31-i:i>=48?95-i:i;};
  for(int y=0;y<64;y++)for(int x=0;x<64;x++)
    if(x<16||x>=48||y<16||y>=48) field[64*y+x]=field[64*flip(y)+flip(x)];
}

int cubic(float u,quad& coeffs){
  float z=u+31.5f;
  int base=int(z)-1;
  for(int k=0;k<4;k++){
    float x=__builtin_fabsf(float(base+k)-z);
    coeffs[k]=x<1.f ? mac(x*x,mac(1.25f,x,-2.25f),1.f)
                    : -.75f*mac(mac(x-5.f,x,8.f),x,-4.f);
  }
  return base;
}

// Rotate before reflecting. The fourth channel of the sample (green-weighted
// luminance) is unused in WAVES mode and never enters the spectral filters.
void resample(int view,int n){
  float s=view<2?0.f:view<4?.30901699f:-.30901699f;
  float c=root(mac(-s,s,1.f));
  for(int i=0;i<n;i++)for(int j=0;j<n;j++){
    float x=mac(j,32.f/(n-1),-16.f),y=mac(i,32.f/(n-1),-16.f);
    quad wx,wy;
    int xx=cubic((view&1?-1.f:1.f)*mac(x,c,-y*s),wx);
    int yy=cubic(mac(x,s,y*c),wy);
    quad p={};
    for(int dx=0;dx<4;dx++){
      quad q={};
      for(int dy=0;dy<4;dy++){
        const quad v=field[(yy+dy)*64+xx+dx];
        q+=v*wy[dy];
      }
      p+=q*wx[dx];
    }
    image[n*i+j]=reduced(p);
  }
}

// Project one 6×6 window onto 13 real and imaginary direction pairs.
// Zero padding around each stencil gives the native 8×8 layout. Ignore
// its known zeros to avoid any reads outside the sampled view.
void response(int y,int x,int s,quad* dst){
  quad total[4]={};
  for(int channel=0;channel<3;channel++){
    quad sums[8]={};
    for(int start=0;start<6;start+=4){
      quad even[8]={},odd[8]={};
      for(int col=start;col<start+4&&col<6;col++)
        for(int row=0;row<6;row+=2){
          int k=col*8+row;
          float a=image[(y+row)*s+x+col][channel],b=image[(y+row+1)*s+x+col][channel];
          #pragma clang loop unroll(full)
          for(int f=0;f<8;f++){
            even[f]=weighted(bank[k][f],a,even[f]);
            odd[f]=weighted(bank[k+1][f],b,odd[f]);
          }
        }
      for(int f=0;f<8;f++)sums[f]+=even[f]+odd[f];
    }
    for(int i=0;i<4;i++)total[i]=maximum(total[i],multiplyAdd(sums[i],sums[i],sums[i+4]*sums[i+4]));
    dst[0][channel]=sums[0][0];
  }
  for(int f=3;f<16;f++)dst[f/4][f%4]=root(total[f/4][f%4]+1.e-6f);
}
void windows(int s){
  int n=(s-6)/2+1, width=(n-3)/2+1;
  side=width-3;
  places=((side*side+31)/32)*32;
  for(int y=0;y<n;y++)for(int x=0;x<n;x++)response(2*y,2*x,s,edges[y][x]);
  for(int i=0;i<width;i++)for(int j=0;j<width;j++)for(int t=0;t<4;t++){
    quad v={};
    for(int y=0;y<3;y++){
      const auto a=edges[2*i+y]+2*j;
      v+=(a[0][t]+a[1][t]+a[2][t])*(1.f/3);
    }
    pooled[i][j][t]=v*(1.f/3);
  }
  for(int i=0;i<side;i++)for(int j=0;j<side;j++)
    for(int k=0;k<4;k++){
      quad* target=patches+64*(side*i+j)+16*k;
      for(int t=0;t<16;t++)target[t]=pooled[i+k][j+t/4][t%4];
    }
  for(int i=side*side*64;i<places*64;i++)patches[i]=quad{};
}

void project(){
  prepare(patches,prepared,places,256);
  multiply<false>(basis,prepared,descriptors,K,places,256);
  int pitch=places/4;
  float unitPosition=1.f/root(float(side));
  for(int j=0;j<pitch;j++){
    auto at=[&](int r)->quad&{return descriptors[r*pitch+j];};
    quad var={},fourth={};
    for(int i=0;i<K;i++){
      quad square=at(i)*at(i);
      at(K+i)=square;
      var+=square;
      fourth=multiplyAdd(square,square,fourth);
    }
    quad linear,energy;
    for(int k=0;k<4;k++){
      linear[k]=unitPosition*reciprocalRoot(maximum(var[k],.0004f));
      energy[k]=unitPosition*reciprocalRoot(maximum(fourth[k],1.e-12f));
    }
    for(int i=0;i<K;i++){
      at(i)*=linear;
      at(i+K)*=energy;
    }
    quad where[4]={};
    for(int k=0;k<4;k++){
      int p=4*j+k;
      if(p>=side*side)continue;
      for(int axis=0;axis<2;axis++){
        int pos=axis?p/side:p%side;
        float z=mac(pos,2.f/(side-1),-1.f);
        where[axis][k]=z;
        where[axis+2][k]=mac(-z,z,.5f);
      }
    }
    for(int i=0;i<24;i++)for(int k=0;k<4;k++)at(2*K+4*i+k)=at(i)*where[k];
  }
}
} // namespace

extern "C" {
byte* pixels(){return photo;}
bf* weights(){return projections[0];}
quad* filters(){return bank[0];}
float* readings(){return facts[0];}
float lay(int ink){
  loadBasis(ink);
  canvas(ink);
  for(auto& v:aggregate)v=quad{};
  return field[32*64+32][0];
}
int sample(int view,int scale){
  resample(view,sizes[scale]);
  windows(sizes[scale]);
  return side;
}
float witness(){project();return descriptors[0][0];}
float accumulate(int scale){
  prepare(descriptors,prepared,H,places);
  multiply<true>(prepared,prepared,gram,H,H,places,scale!=0);
  return gram[0][0];
}
float normalize(){
  for(auto& v:history)v=quad{};
  return unit(gram,F);
}
float refine(){
  prepare(gram,prepared,H,H);
  multiply<true>(prepared,prepared,work,H,H,H);
  for(int t=0;t<F;t++){
    history[t]=(history[t]+gram[t])*1.25f;
    gram[t]=multiplyAdd(gram[t],quad{}+3.f,-work[t]);
  }
  return gram[0][0];
}
float publish(){
  // Keep the alternating row/column quarter and normalize it separately.
  for(int r=0;r<H/2;r++)for(int c=0;c<H/8;c++){
    int p=r*H/2+2*c;
    quad a=history[p]+gram[p],b=history[p+1]+gram[p+1];
    features[r*(H/8)+c]=__builtin_shufflevector(a,b,1,3,5,7);
  }
  unit(features,F/4);
  for(int i=0;i<F/4;i++)aggregate[i]+=features[i];
  return features[0][0];
}
float compress(int ink){
  for(int i=0;i<F/4;i++){
    quad f=reduced(aggregate[i]);
    __builtin_memcpy(facts[ink]+4*i,&f,sizeof(f));
  }
  return facts[ink][0];
}
}
