// Scope V8's fdlibm functions to the six-face controller and its two test
// readouts. See tools/solve/trig.mjs and vendor/V8-LICENSE.txt. This module
// never patches globals. MuJoCo itself still requires WebAssembly.
import {file} from '../copula/starts.js';
const sha='59f647bb40306a0e8a4dba3251b24711304d23dc5e203a22566a758b170304d7';
const bytes=await file('../solve/vendor/trig.bin',sha);
async function reference(){
  try{
    if(!WebAssembly.validate(bytes))return null;
    const {instance:{exports:{sin,cos,asin,acos,atan2}}}=await WebAssembly.instantiate(bytes);
    return Object.freeze(Object.assign(Object.create(Math),{sin,cos,asin,acos,atan2}));
  }catch(error){
    if(error instanceof WebAssembly.CompileError||error instanceof WebAssembly.LinkError)return null;
    throw error;
  }
}
export const solverMath=await reference()||Math;
export const mathMode=solverMath===Math?'native':'v8';
