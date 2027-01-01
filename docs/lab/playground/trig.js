// JavaScript translation of V8's fdlibm short-range trigonometry.
// https://github.com/nodejs/node/blob/v24.14.0/deps/v8/src/base/ieee754.cc
// See LICENSE-V8.txt for the V8 license.
// ====================================================
// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
//
// Developed at SunSoft, a Sun Microsystems, Inc. business.
// Permission to use, copy, modify, and distribute this
// software is freely granted, provided that this notice
// is preserved.
// ====================================================
// The original source code covered by the above license above has been
// modified significantly by Google Inc.
// Copyright 2016 the V8 project authors. All rights reserved.

const scratch=new DataView(new ArrayBuffer(8));
function high(x){scratch.setFloat64(0,x);return scratch.getUint32(0)&0x7fffffff}
function hi(x){scratch.setUint32(0,x);scratch.setUint32(4,0);return scratch.getFloat64(0)}
function kc(x,y){
  const abs=high(x);
  if(abs<0x3e400000)return 1;
  const z=x*x;
  const r=z*(4.16666666666666019037e-2+z*(-1.38888888888741095749e-3+
    z*(2.48015872894767294178e-5+z*(-2.75573143513906633035e-7+
    z*(2.08757232129817482790e-9+z*-1.13596475577881948265e-11)))));
  if(abs<0x3fd33333)return 1-(.5*z-(z*r-x*y));
  const q=abs>0x3fe90000?.28125:hi(abs-0x00200000);
  return (1-q)-((.5*z-q)-(z*r-x*y));
}
function ks(x,y,tail){
  if(high(x)<0x3e400000)return x;
  const z=x*x,v=z*x,s1=-1.66666666666666324348e-1;
  const r=8.33333333332248946124e-3+z*(-1.98412698298579493134e-4+
    z*(2.75573137070700676789e-6+z*(-2.50507602534068634195e-8+z*1.58969099521155010221e-10)));
  return tail?x-((z*(.5*y-v*r)-y)-v*s1):x+v*(s1+z*r);
}
function trig(x,phase){
  const abs=high(x);
  if(abs<=0x3fe921fb)return phase?kc(x,0):ks(x,0,false);
  // The short and medium reductions cover these tracks. Defer very large angles.
  if(abs>0x413921fb)return phase?Math.cos(x):Math.sin(x);
  const p=1.57079632673412561417,pt=6.07710050650619224932e-11;
  const q=6.07710050630396597660e-11,qt=2.02226624879595063154e-21;
  const n=abs<0x4002d97c?1:Math.trunc(Math.abs(x)*6.36619772367581382433e-1+.5);
  let r=Math.abs(x)-n*p,w=n*pt;
  const bits=()=>((abs>>>20)-(high(r-w)>>>20));
  if(n===1){
    if(abs===0x3ff921fb){r-=q;w=qt}
  }else if((n>=32||abs===high(n*Math.PI/2))&&bits()>16){
    let t=r;
    r=t-n*q;
    w=n*qt-((t-r)-n*q);
    if(bits()>49){
      t=r;
      const a=n*2.02226624871116645580e-21;
      r=t-a;
      w=n*8.47842766036889956997e-32-((t-r)-a);
    }
  }
  const y=r-w,z=(r-y)-w;
  const v=(n+phase)&1?kc(y,z):ks(y,z,true);
  const neg=!!((n+phase)&2)!==(phase===0&&x<0);
  return neg?-v:v;
}
export function sin(x){return trig(x,0)}
export function cos(x){return trig(x,1)}

const atanHi=[4.63647609000806093515e-1,7.85398163397448278999e-1,9.82793723247329054082e-1,1.570796326794896558];
const atanLo=[2.26987774529616870924e-17,3.06161699786838301793e-17,1.39033110312309984516e-17,6.12323399573676603587e-17];
const at=[3.33333333333329318027e-1,-1.99999999998764832476e-1,1.42857142725034663711e-1,
  -1.11111104054623557880e-1,9.09088713343650656196e-2,-7.69187620504482999495e-2,
  6.66107313738753120669e-2,-5.83357013379057348645e-2,4.97687799461593236017e-2,
  -3.65315727442169155270e-2,1.62858201153657823623e-2];
function atanPositive(x){
  const ix=high(x);
  if(ix>=0x44100000)return atanHi[3]+atanLo[3];
  if(ix<0x3e400000)return x;
  let i=-1;
  if(ix>=0x40038000){i=3;x=-1/x}
  else if(ix>=0x3ff30000){i=2;x=(x-1.5)/(1+1.5*x)}
  else if(ix>=0x3fe60000){i=1;x=(x-1)/(x+1)}
  else if(ix>=0x3fdc0000){i=0;x=(2*x-1)/(2+x)}
  const z=x*x,w=z*z;
  const a=z*(at[0]+w*(at[2]+w*(at[4]+w*(at[6]+w*(at[8]+w*at[10])))));
  const b=w*(at[1]+w*(at[3]+w*(at[5]+w*(at[7]+w*at[9]))));
  return i<0?x-x*(a+b):atanHi[i]-((x*(a+b)-atanLo[i])-x);
}
const hostAtan=Math.atan2;
export function atan2(y,x){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x===0||y===0)return hostAtan(y,x);
  const k=(high(y)-high(x))>>20;
  if(k>60)return y<0?-Math.PI/2:Math.PI/2;
  const a=x<0&&k< -60?0:atanPositive(Math.abs(y/x));
  const result=x>0?a:Math.PI-(a-1.2246467991473531772e-16);
  return y<0?-result:result;
}
