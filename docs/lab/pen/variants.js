import {easonControls} from './eason/menu.js';
import {smoothControls} from './smooth/menu.js';
import {swivelControls} from './swivel/menu.js';
import {fingerControls} from './fingers/menu.js?v=drops2';
import {reachControls} from './reach/menu.js?v=reach22';
import {stageControls} from './stages/menu.js?v=paired';
import {rehearsalControls} from './rehearsal/menu.js';
import {wholeControls} from './ws/menu.js';
import {pairedControls} from './paired/menu.js';
import {rulfControls} from './rulf/menu.js';

import {pearlControls} from './pearl/menu.js';

export function variant(search,tr,svg,signal){
  return pearlControls(search,tr,svg)
    ??easonControls(search,tr,svg)
    ??smoothControls(search,tr,svg)
    ??swivelControls(search,tr,svg)
    ??fingerControls(search,tr,svg)
    ??reachControls(search,tr,svg)
    ??rulfControls(search,tr,svg)
    ??rehearsalControls(search,tr,svg)
    ??wholeControls(search,tr,svg)
    ??pairedControls(search,tr,svg,signal)
    ??stageControls(search,tr,svg);
}
