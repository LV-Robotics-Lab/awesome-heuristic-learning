import {verified} from '../upstream.js';
import {load as workcell} from '../myjepa/index.js?v=workcell1';
import {root,hashes} from './starts.js';
import {settings,source} from './settings.js';
import {planner} from './planner.js';
import {additions} from './guide.js';

async function bytes(file,signal){
  const response=await fetch(new URL(file,import.meta.url),{signal});
  if(!response.ok)throw Error(file+' HTTP '+response.status);
  return response.arrayBuffer();
}
export async function starts(task,signal){
  const raw=await bytes(task+'.bin',signal);
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  const records=await verified(await new Response(stream).arrayBuffer(),hashes[task]);
  return {root,records};
}

export async function load(params){
  const {zh=false,signal,options=settings(new URLSearchParams()),observe}=params;
  const {task,actor}=options,t=(en,cn)=>zh?cn:en;
  const hl=actor!=='ref',state={};
  const edition={
    starts:name=>starts(name,signal),
    onImage:observe?.image,onCommand:observe?.command,
    planner:hl?planner(state,observe?.decision):null,
    explain:hl?additions(task):null
  };
  const api=await workcell({...params,options,edition});
  const {reset,detail}=api;
  api.reset=()=>{
    for(const k in state)delete state[k];
    reset();
  };
  api.detail=()=>({...detail(),hl15:{...state,actor}});
  api.source=source+'original/build_local_rgb_overlay.py';
  api.sourceSpec={id:'hl15'};
  api.guide.summary=t(
    'The browser runs the RGB controller as JavaScript. Original shows the Python generator for both versions. The arm commands and scoring use the shared MyJEPA simulator. The two-push label stays inside the environment.',
    '浏览器运行 RGB 控制器的 JavaScript 移植。原始代码页展示生成两版策略的 Python 工具。机械臂执行与判分沿用 MyJEPA 环境。策略看不到双推任务标签。');
  return api;
}
export async function original({signal}){
  return verified(await bytes('build_local_rgb_overlay.py',signal),
    '151b4db00cd76c3f8799fc827999771e2947996cf03bbaa00e91bed3aab1ac1f');
}
