// Rebuild the scoped five-function V8/fdlibm dependency.
// Original notices and redistribution terms are in vendor/V8-LICENSE.txt.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const [source,compiler,license]=process.argv.slice(2);
if(!license)throw Error('node tools/solve/trig.mjs ieee754.cc wasi-sdk-35.0 V8-LICENSE [--write]');
const lab=fileURLToPath(new URL('../../docs/lab/solve/vendor/',import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync(source,'utf8'),terms=readFileSync(license,'utf8');
assert.equal(hash(raw),'badd30a2643ed785dcfbbce42f95c2522ccea3605cd39e2933467688aae1de14');
assert.equal(hash(terms),'6ab33af8774a0f396ee3aeeb761e3229057682d6f9fa7f572e390c2cb3a6e509');
const notice=raw.split('\n').slice(0,14).join('\n')+'\n\n'+terms;
const prefix=`#include <bit>
#include <cmath>
#include <limits>
#include <cstdint>
#define V8_WARN_UNUSED_RESULT
#define V8_INLINE inline
namespace v8::base {
using std::bit_cast;
template<typename T> T NegateWithWraparound(T x) { return static_cast<T>(0u - static_cast<uint32_t>(x)); }
template<typename T> T SubWithWraparound(T x,T y) { return static_cast<T>(static_cast<uint32_t>(x)-static_cast<uint32_t>(y)); }
inline double Divide(double x,double y) { return x/y; }
}
`;
const suffix=`#define M(name) __attribute__((export_name(#name))) double f ## name(double x){return v8::base::ieee754::name(x);}
M(sin) M(cos) M(asin) M(acos)
__attribute__((export_name("atan2"))) double fatan2(double y,double x){return v8::base::ieee754::atan2(y,x);}
`;
const tmp=mkdtempSync(join(tmpdir(),'cube-math-'));
const run=(cmd,args)=>execFileSync(resolve(compiler,'bin',cmd),args,{cwd:tmp,stdio:'inherit'});
try{
  writeFileSync(join(tmp,'trig.cpp'),prefix+raw.replace(/^#include[^\n]*\n/gm,'')+suffix);
  run('clang++',['-std=c++20','-O2','-ffp-contract=on','-fno-exceptions','-fno-rtti','-fwrapv',
    '-S','-emit-llvm','trig.cpp','-o','a.ll']);
  // Force contraction only where the compiler already selected fmuladd.
  // WebAssembly otherwise rounds twice. No relaxed SIMD or host FMA required.
  const ir=readFileSync(join(tmp,'a.ll'),'utf8');
  assert.ok(ir.includes('llvm.fmuladd.f64'));
  writeFileSync(join(tmp,'b.ll'),ir.replaceAll('llvm.fmuladd.f64','llvm.fma.f64'));
  run('clang',['-O2','-Wl,--strip-all','-mexec-model=reactor','-ffp-contract=off','b.ll','-o','trig.wasm']);
  const bytes=readFileSync(join(tmp,'trig.wasm'));
  assert.equal(hash(bytes),'59f647bb40306a0e8a4dba3251b24711304d23dc5e203a22566a758b170304d7');
  if(process.argv.includes('--write')){
    writeFileSync(join(lab,'V8-LICENSE.txt'),notice);
    writeFileSync(join(lab,'trig.bin'),bytes);
  }
  assert.equal(readFileSync(join(lab,'V8-LICENSE.txt'),'utf8'),notice);
  assert.deepEqual(readFileSync(join(lab,'trig.bin')),bytes);
  const {instance:{exports:math}}=await WebAssembly.instantiate(bytes);
  console.log('Scoped V8 functions',hash(bytes),bytes.length);
  // This comparison characterizes the current host. Only an identical V8
  // build and compiler target is expected to agree on every sample.
  for(const name of ['acos','asin','sin','cos','atan2']){
    let state=18,differences=0;
    const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
    const wide=name==='sin'||name==='cos',sample=()=>(random()-.5)*2*(wide?9:1);
    for(let i=0;i<100000;i++){
      const x=sample(),y=sample();
      if(Math[name](x,y)!==math[name](x,y))differences++;
    }
    console.log(name,'vs current Node',differences,'differences / 100,000');
  }
}finally{rmSync(tmp,{recursive:true,force:true})}
