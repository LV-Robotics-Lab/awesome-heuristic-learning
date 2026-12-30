import {normalize,digits,fingers,gestures,motions,methods} from './options.js';

export function menu(head,query,t){
  const [split,num]=(query.get('dexHand')||'test').split('-');
  const options=normalize({split,subject:Number(num)-1,gesture:query.get('dexMove'),candidate:query.get('dexPolicy')});
  const selection=options.split+(options.subject<0?'':'-'+(options.subject+1));
  const item=(k,name,selected)=>'<option value="'+k+'"'+(k===selected?' selected':'')+'>'+name+'</option>';
  const examples=[['test',t('Test','测试'),8],['dev',t('Dev','开发'),4]].map(([key,name,n])=>
    '<optgroup label="'+name+'">'+item(key,name+t(' · All',' · 全部'),selection)+
    Array.from({length:n},(_,i)=>item(key+'-'+(i+1),name+' #'+(i+1),selection)).join('')+'</optgroup>').join('');
  const programs=[
    ['solution',t('358 B · Full','358 B · 完整')],
    ['curl',t('250 B · Curl','250 B · 屈伸')],
    ['static',t('34 B · Static','34 B · 静态')]
  ].map(([key,name])=>item(key,name,options.candidate)).join('');
  const moves=gestures(t);
  const gesturesList=['all',...motions].map(k=>item(k,moves[k],options.gesture)).join('');
  const digitNames=t(digits.map(x=>x==='Middle'?'Mid':x),fingers);
  const jointNames=Array.from({length:22},(_,j)=>{
    const i=j<5?0:j<9?1:j<13?2:j<17?3:4;
    return item(String(j),'q'+j+' · '+digitNames[i],'0');
  }).join('');
  const control=(cls,label,list)=>'<select class="dk-'+cls+'" aria-label="'+label+'">'+list+'</select>';
  const overlay='<div class="dk-controls">'+
    control('program',t('Retargeting program','重定向程序'),programs)+
    control('sample',t('Synthetic hand and split','合成手型和分组'),examples)+
    control('gesture',t('Gesture','手势'),gesturesList)+'</div>'+
    '<div class="dk-legend"><button type="button" class="dk-visibility" aria-pressed="true">'+
      t('Targets','目标')+'</button><span>'+t('Tip error','指尖误差')+'</span></div>'+
    '<div class="dk-angle">'+control('joint',t('Applied joint angle','已应用的关节角'),jointNames)+
    '<output></output></div>';
  return {head,options,overlay,size:methods[options.candidate]+' B',
    note:t('Synthetic hand tracking at 30 Hz. The 21 targets drive 22 joint angles. Select a joint to follow its angle in radians.',
      '以 30 赫兹跟踪合成手势。21 个目标点映射到 22 个关节。选中关节即可查看其角度，单位是弧度。'),
    bind(root,change){
      const q=k=>root.querySelector('.dk-'+k);
      const program=q('program'),sample=q('sample'),motion=q('gesture'),joint=q('joint');
      const output=q('angle').querySelector('output');
      program.onchange=sample.onchange=motion.onchange=()=>change('dex-keypoints',null,{
        dexPolicy:program.value,dexHand:sample.value,dexMove:motion.value
      });
      let last,names;
      function paint(s){
        last=s.dex;
        names??=last.reference?.joints;
        const j=Number(joint.value);
        if(names)joint.title=names[j];
        const text=last.applied[j].toFixed(3)+' rad';
        if(output.textContent!==text)output.textContent=text;
      }
      joint.addEventListener('change',()=>last&&paint({dex:last}));
      return paint;
    }
  };
}

export function setStudy(url,settings){
  if(settings.dexPolicy&&settings.dexPolicy!=='solution')url.searchParams.set('dexPolicy',settings.dexPolicy);
  if(settings.dexHand&&settings.dexHand!=='test')url.searchParams.set('dexHand',settings.dexHand);
  if(settings.dexMove&&settings.dexMove!=='all')url.searchParams.set('dexMove',settings.dexMove);
}
