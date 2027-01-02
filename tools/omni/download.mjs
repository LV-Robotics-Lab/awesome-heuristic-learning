// Download only the three pinned public inputs required to repeat the check.
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {load} from '../../docs/lab/omni/data.js';
const directory=process.argv[2];
if(!directory)throw Error('Supply an empty directory.');
await mkdir(directory,{recursive:true});
for(const name of ['episodes.zip','dictionary.npz','pred.npz']){
  const data=await load(name,new AbortController().signal);
  await writeFile(join(directory,name),data,{flag:'wx'});
  console.log(name,data.length);
}
