import {names} from './assets.js';
import {scenes} from './scenes.js';

export const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';
export const deg=r=>r*180/Math.PI;
export const txt=(el,s)=>{if(el.textContent!==String(s))el.textContent=s};
export function makeLabels(t){
  const terrain=t(['Indoor','Flat','Hill','Outdoor','Journey','Mountain','Field','Track'],
                  ['室内','平地','坡道','户外','混合','山路','多地表','固定跑道']);
  const course=Object.fromEntries(['indoor','flat','hill','outdoor','journey','mountain','field','track']
    .map((k,i)=>[k,terrain[i]]));
  const gaits=t(['Walk','Run','Walk','Run','Auto','Jump','Hurdle','Back roll','Circuit'],
                ['步行','跑步','步行','跑步','自动走跑','跳跃','跨栏','后滚翻','四段联程']);
  const gait=g=>gaits[['walk','run','track_walk','track_run','auto','jump','step','roll','circuit'].indexOf(g)];
  const jump=t(['Settle','Crouch','Push','Flight','Land','Stand','Done'],
               ['站稳','屈膝','起跳','腾空','着地','站立','完成']);
  const roll=t(['Rock','Kick','Curl','Invert','Over','Reach','Balance','Brace','Press','Sweep','Land','Rise'],
               ['蓄力','蹬腿','团身','倒转','翻越','伸臂','平衡','支撑','推起','摆腿','落地','起身']);
  const why=t(['Start','Open','Narrow','Slope','Obstacle','Stale','Hold','Braced','Rise'],
              ['开始','开阔','狭窄','坡道','障碍','过期','保持','支撑','起身']);
  const movement=t(['Cruise','Brake','Transfer','Finish','Action'],['匀速','减速','切换','站停','动作']);
  const limbs=t(['Hip roll','Hip yaw','Hip pitch','Knee','Ankle pitch','Ankle roll',
    'Shoulder pitch','Shoulder roll','Shoulder yaw','Elbow pitch','Elbow roll'],
    ['髋侧摆','髋偏转','髋俯仰','膝','踝俯仰','踝侧摆','肩俯仰','肩侧摆','肩偏转','肘俯仰','肘侧摆']);
  return {
    gaits,why,course,gait,jump,roll,
    title(i){
      const [c,g,s]=scenes[i];
      return course[c]+' · '+gait(g)+' · '+s;
    },
    joint(i){
      const side=i<6||i>=12&&i<17?t('L ','左'):t('R ','右');
      return side+limbs[i<12?i%6:6+(i-12)%5];
    },
    action(f){
      const task=f.status[3],stage=f.status[5];
      if(task===5)return [gaits[task],jump[stage]??'#'+stage];
      if(task===7)return [gaits[task],stage===0?jump[0]:stage===6?jump[6]:roll[stage-10]??'#'+stage];
      if(task===6)return [gaits[task],f.status[26]<0?t('Held','未放行'):f.status[26]>0?t('Cleared to step','获准迈步'):t('Probe','扫描')];
      if(task===4){
        if(f.stamp.encode==null)return [gaits[task],why[0]];
        return [gaits[f.nav[3]]||gaits[task],movement[f.nav[5]]??'#'+f.nav[5]];
      }
      // Use the last firmware tick, which can lag the host after integration.
      return [gaits[task],f.status[33]-f.status[31]<500?t('Settle','站稳'):
        f.status[33]>f.status[35]?t('Stop','停止'):t('Stride','迈步')];
    }
  };
}
export function parse(params){
  const name=params.get('zGait'),camera=params.get('zCam');
  const slot=params.get('zSlot'),plant=params.get('zPlant');
  return {
    options:{name:names.includes(name)?name:names[0],
      ...(['off','monitor','assist'].includes(camera)&&{camera}),
      ...(['0','250'].includes(slot)&&{slot:+slot}),
      ...(params.get('zHz')==='50'&&{fps:50}),...(plant==='ideal'&&{plant})},
    at:Math.max(0,Math.min(27001,Math.round(Number(params.get('zTick'))||0)))
  };
}
export function link(options,at=0){
  const u=new URL(location.href);
  for(const k of ['zGait','zCam','zHz','zPlant','zSlot','zTick'])u.searchParams.delete(k);
  if(options.name!==names[0])u.searchParams.set('zGait',options.name);
  if(options.camera)u.searchParams.set('zCam',options.camera);
  if(options.fps===50&&options.camera!=='off')u.searchParams.set('zHz','50');
  if(options.plant==='ideal')u.searchParams.set('zPlant','ideal');
  if(options.slot===0)u.searchParams.set('zSlot','0');
  if(at>0)u.searchParams.set('zTick',at);
  return u;
}
export function matchScore(c,b){
  return c&&b&&c.name===b.name&&c.fps===b.fps&&c.camera===b.camera&&
    c.plant===b.plant&&c.phase===b.slot*1000;
}
export function goals(text){
  const raw=text.match(/struct goal\s*\{([^}]+)\}/)[1].replace(/\/\*[\s\S]*?\*\//g,'');
  return raw.replace(/\bdouble\b/g,'').split(/[,;\s]+/).filter(Boolean);
}
