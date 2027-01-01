import {asset as load,text,manifest} from '../novak101/sources.js';
export const home='https://github.com/AidenNovak/open-heuristic-lab';
export const specHash='20a2a0327774ad815e38d68622bc1db09323472c7e59055d24692320b3998834';
export const asset=(file,signal,sha)=>load('../novakfoam/'+file,signal,sha);
export const getSpec=async signal=>JSON.parse(text(await asset('models.json',signal,specHash)));
export async function sources(signal){
  const spec=await getSpec(signal);
  const src=name=>home+'/blob/'+spec.revision+'/'+(name==='LICENSE'?'':spec.folder+'/')+name;
  const files=await Promise.all(Object.entries(spec.sources).map(async([name,sha])=>{
    const bytes=await (name.endsWith('.xml')?load('so101_new_calib_camera.xml',signal,sha):
      asset('src/'+name.replace('/','-')+'.txt',signal,sha));
    return [name,{text:text(bytes),link:src(name),title:name}];
  }));
  return Object.fromEntries(files);
}
export const anchor=async signal=>{
  const {v2}=await manifest('models',signal);
  return {meta:v2.compact,payload:await load('robot.bin',signal,v2.payload)};
};
