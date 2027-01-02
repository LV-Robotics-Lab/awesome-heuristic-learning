import {verified} from '../upstream.js';
export const base='https://github.com/AfonsoZhang/tiny-shift-mnist/blob/3f66dd0da03ea89e794d63ccc451dd8254df0601/';
const hashes={
  358:'0b54643433bf42dcdebb04acf0c3b0d0cb2ee922249c3fb4d9910f956073b707',
  339:'212ab64dbded03f55a78dc6a84b4eacd6ce5f5b445818626b1a49fa8108eef5f',
  299:'8ac6aa24ba4c247a33e3b89325b5b1b09dcbd8f30b245f3f8b7e3e39c8a15708',
  260:'1246c5730b621a38e27a59f506cd1128da2ca35b8cc5a9b5ae61ebe196793a71'
};
const asset=path=>new URL(path,import.meta.url).href;
async function get(name,hash){
  const r=await fetch(asset(name));
  if(!r.ok)throw Error(name+' '+r.status);
  const data=new Uint8Array(await r.arrayBuffer());
  return hash?verified(data,hash):data;
}
async function bootPython(){
  const {loadPyodide}=await import('../pybot/python/pyodide.mjs');
  const py=await loadPyodide({indexURL:asset('../pybot/python/'),packageBaseUrl:asset('../hlimage/wheels/')});
  await py.loadPackage('numpy',{checkIntegrity:true,messageCallback(){},errorCallback(m){throw Error(m)}});
  return py;
}
export async function boot(){
  const [py,driver, ...scripts]=await Promise.all([bootPython(),get('observe.py'),
    ...Object.keys(hashes).map(n=>get('phase'+n+'.py',hashes[n]))]);
  py.FS.writeFile('observe.py',driver);
  const files={};
  for(const bytes of scripts){
    const path='phase'+bytes.length+'.py';
    py.FS.writeFile(path,bytes);
    files[path]={link:base+path,text:new TextDecoder().decode(bytes)};
  }
  files['observe.py']={link:'https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/tiny-shift-mnist/observe.py',
    text:new TextDecoder().decode(driver)};
  py.runPython('import observe');
  return {py,files,trace:py.runPython('observe.trace')};
}
