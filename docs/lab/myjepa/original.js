import {repo,sha} from './settings.js';
import {original as upstream,verified} from '../upstream.js';
const files=[
  ['vision.py','715cb2e09a6e18b26bfba9733743eb70d2abfda9b4899909411c60f8b6da1837'],
  ['calibration.py','52bc5e791f6113bdcd9c7e7ddd1ee26c34a4c05ba03288686632a6c750ae27e4'],
  ['policy.py','eac70d855c96e0fdb0126d4ca84841c74f158287ad896e0e31900e9ffad78f33']
];
export async function original({signal}){
  const parts=await Promise.all(files.map(([name,digest])=>upstream({
    repo,sha,path:'rgb/'+name,file:'hl-myjepa-'+name+'.txt',digest,signal
  })));
  return verified(await new Blob(parts).arrayBuffer(),'e2f128a720fc85d0e6719d0d0ec71f152efdc6dbaad2a094aa4a1419ca9caeab');
}
