// Exact measure() grid. The nominal run is also the mu = 1.1 friction run.
export const moves=['spin','cube','roll','knob'];
export const names=t=>[t('Spin ball','转球'),t('Turn cube','转方块'),t('Roll rod','滚杆'),t('Turn knob','拧旋钮')];
const n=x=>x>0?'+'+x:String(x);
export function trials(move,t=(a,b)=>a){
  const list=[{key:'rest',name:t('Rest','静止起始')+' · μ 1.1',entry:true}];
  for(let i=1;i<=10;i++)list.push({key:'start-'+i,name:t('Offset ','偏移 ')+'#'+i,entry:true,draw:i});
  for(const mu of [.9,1.3,.4,.5,.7,1.5])list.push({key:'mu-'+mu,name:t('Friction','摩擦')+' · '+mu,
    group:'friction',cond:String(mu),entry:mu===.9||mu===1.3});
  for(const mm of [-3,-2,-1,1,2,3])list.push({key:'grow-'+mm,name:t('Size','尺寸')+' · '+n(mm)+' mm',group:'growth_mm',cond:n(mm)});
  for(const gain of [.5,2])list.push({key:'gain-'+gain,name:t('Gain','增益')+' · ×'+gain,group:'servo_gain',cond:'x'+gain});
  if(move!=='knob'){
    for(const deg of [5,10]){
      for(const [dir,txt]of [['fingertips','指尖'],['wrist','手腕'],['thumb','拇指'],['little finger','小指']]){
        list.push({key:'tilt-'+deg+'-'+dir.split(' ')[0],name:deg+'° → '+t(dir,txt),group:'tilt',cond:deg+' deg toward the '+dir});
      }
    }
  }
  return list;
}
export function normalize(input={}){
  const move=moves.includes(input.move)?input.move:'spin';
  const items=trials(move);
  const trial=items.find(c=>c.key===input.trial)||items[0];
  return {move,trial:trial.key,draw:trial.draw||0,entry:!!trial.entry};
}
