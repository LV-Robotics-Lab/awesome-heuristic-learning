// BF16 Gram matrices and projections for the browser version of rules.
// Each row stores four adjacent signals in the SIMD lanes. The reduction
// order matches a sequence of TDPBF16PS instructions on 32-element blocks.
#pragma once
#ifdef __wasm__
#include <wasm_simd128.h>
#endif
namespace matrix {
using u32 = unsigned;
using quad = float __attribute__((vector_size(16)));
using bits = unsigned __attribute__((vector_size(16)));

inline quad reduced(quad x){
  bits a=__builtin_bit_cast(bits,x);
  return __builtin_bit_cast(quad,(a + 32767u + ((a>>16)&1u)) & 0xffff0000u);
}

inline void transpose(quad a,quad b,quad c,quad d,quad* out,int stride){
  quad lo=__builtin_shufflevector(a,b,0,4,1,5);
  quad hi=__builtin_shufflevector(a,b,2,6,3,7);
  quad lx=__builtin_shufflevector(c,d,0,4,1,5);
  quad hx=__builtin_shufflevector(c,d,2,6,3,7);
  out[0]=__builtin_shufflevector(lo,lx,0,1,4,5);
  out[stride]=__builtin_shufflevector(lo,lx,2,3,6,7);
  out[2*stride]=__builtin_shufflevector(hi,hx,0,1,4,5);
  out[3*stride]=__builtin_shufflevector(hi,hx,2,3,6,7);
}

inline void prepare(const quad* rows,quad* out,int n,int width){
  const int step=width/4;
  for(int r=0;r<n;r+=4){
    for(int i=0;i<step;i++){
      const quad* p=rows+r*step+i;
      transpose(reduced(p[0]),reduced(p[step]),reduced(p[step*2]),reduced(p[step*3]),out+4*i,1);
    }
    out+=width;
  }
}

// BF16 by BF16 products in these matrices fit exactly in binary32.
// A browser that uses fused multiply-add gets the same result here.
inline quad weighted(quad x,float a,quad running){
#if defined(__wasm_relaxed_simd__)
  return (quad)wasm_f32x4_relaxed_madd((v128_t)x,wasm_f32x4_splat(a),(v128_t)running);
#elif defined(__aarch64__)
  return __builtin_elementwise_fma(x,(quad){a,a,a,a},running);
#else
  return x*a+running;
#endif
}

template<bool symmetric>
inline void multiply(const quad* a,const quad* b,quad* out,int rows,int cols,int width,bool append=false){
  const int stride=cols/4;
  for(int r=0;r<rows;r+=4){
    for(int c=symmetric?r:0;c<cols;c+=4){
      quad* dest=out+r*stride+(c/4);
      quad sums[4]={};
      if(append) for(int p=0;p<4;p++)sums[p]=dest[p*stride];
      for(int k=0;k<width;k+=32){
        quad even[4]={},odd[4]={};
        const quad* l=a+width*(r/4)+k;
        const quad* right=b+width*(c/4)+k;
        #pragma clang loop unroll_count(2)
        for(int i=0;i<32;i+=2){
          #pragma clang loop unroll(full)
          for(int p=0;p<4;p++){
            even[p]=weighted(right[i],l[i][p],even[p]);
            odd[p]=weighted(right[i+1],l[i+1][p],odd[p]);
          }
        }
        for(int p=0;p<4;p++) sums[p]+=even[p]+odd[p];
      }
      for(int p=0;p<4;p++)dest[p*stride]=sums[p];
      if(symmetric && r!=c)
        transpose(sums[0],sums[1],sums[2],sums[3],out+c*stride+r/4,stride);
    }
  }
}
}
