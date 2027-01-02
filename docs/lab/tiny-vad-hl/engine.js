import {runtime} from '../jepa2265/source.js';
import {verified} from '../upstream.js';

export const revision='bc5ec828f6ab7007d8f200bf07b2b5e9beeeaf9a';
export const link='https://github.com/LIHUA919/tiny-vad-hl/blob/'+revision+'/';
const files={
  'vad_a.py':'63ebbfe78f5b283b71eaa47fbe407f102e3f32c1b3dc40a8bde46d3e66d5040b',
  'vad_b.py':'0a62662590700bb869ac5171dd1edf515aab30a85d9469ac4afee22f72ca0470',
  'stops.py':'cb51c646050f24d7e55f103810d10d3cfececf38564b7fc4371cbaaf057437c7'
};

async function read(name){
  const response=await fetch(new URL(name,import.meta.url));
  if(!response.ok)throw Error(name+' · '+response.status);
  const bytes=await verified(await response.arrayBuffer(),files[name]);
  return new TextDecoder().decode(bytes);
}

export async function init(){
  const [py,a,b,probes]=await Promise.all([runtime(),...Object.keys(files).map(read)]);
  py.FS.writeFile('vad_a.py',a);
  py.FS.writeFile('vad_b.py',b);
  py.runPython(probes);
  const reset=py.globals.get('reset_stream'),analyze=py.globals.get('analyze');
  return {py,text:[a,b],reset,chunk:bytes=>JSON.parse(analyze(bytes))};
}
