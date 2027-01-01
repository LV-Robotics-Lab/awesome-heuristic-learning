import {simulateFoam} from '../engine.js?v=pa9';
import {bindLine} from './source-map.js';
import {sources,asset} from './assets.js';
import {physics} from './models.js';

export const init=(signal,opts)=>simulateFoam(signal,{sources,asset,physics,bindLine,dir:'/novakpa/'},opts);
