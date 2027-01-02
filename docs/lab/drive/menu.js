const settings=['traffic','track','scenario','pilot','versus','lineMath','line','parkRun','parkRound','parkTick','parkHeading','raceSeed','raceMode'];

export function clearDrive(url){
  for(const k of settings)url.searchParams.delete(k);
}

export function driveMenu(select,t,kind){
  select.title=select.ariaLabel=t('Driving task','驾驶任务');
  for(const [id,en,zh] of [
    ['car','CarRacing','赛道'],['adaptive','Adaptive racing','自适应调速'],['highway','Highway','高速路'],['roundabout','Roundabout','环岛'],
    ['line','Line follower','小车循迹'],['parking','Parallel parking','侧方停车']
  ])select.add(new Option(t(en,zh),id));
  select.value=kind||'car';
  if(select.selectedIndex<0)select.value='car';
  select.onchange=()=>{
    const url=new URL(location.href);
    clearDrive(url);
    url.hash=select.value==='adaptive'?'kori-racing':select.value==='parking'?'hl-lab-parking':'drive';
    if(!['car','adaptive','parking'].includes(select.value))url.searchParams.set('traffic',select.value);
    location.assign(url);
  };
  return select;
}
