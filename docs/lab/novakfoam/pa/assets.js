import {asset as load,text} from '../../novak101/sources.js';
export const home='https://github.com/AidenNovak/open-heuristic-lab';
export const specHash='4774671a8d8ec27af918cca807ec1eaca69db14abd3ece79e381716ff6b9b3b9';
export const asset=(file,signal,sha)=>load('../novakfoam/pa/'+file,signal,sha);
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
