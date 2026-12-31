import {loadAssets} from './wheel.js';
import {fixtures} from './fixtures.js';

export function model(mj,xml,signal,local=false){
  return loadAssets(mj,fixtures.wheel,'fetch',signal,local,()=>mj.MjModel.from_xml_path('/fetch/'+xml+'.xml'));
}
