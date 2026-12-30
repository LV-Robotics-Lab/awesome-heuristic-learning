import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_CORE||'playwright-core');
export const start=()=>chromium.launch({channel:process.env.HP_BROWSER||'chrome',args:[
  '--enable-unsafe-swiftshader','--disable-component-update','--no-first-run','--disable-sync',
  '--renderer-process-limit=1','--num-raster-threads=1']});
export async function physics(){
  const {default:init}=await import('./lab/vendor/mj42/init.js');
  const r=await fetch('./lab/vendor/mj42/mujoco.bin');
  const wasmBinary=await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  return init({wasmBinary});
}
