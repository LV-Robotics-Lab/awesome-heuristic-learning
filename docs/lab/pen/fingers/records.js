// The page reads the archived outcomes on demand. The worker has no access to
// this module. Selecting a row starts its Python program from the release.
const size=128,first=845230,splits='TABCDE';
export async function records(box,{pair,mode,seed},tag,t,run){
  const table=document.createElement('div');
  table.className='pf-records';
  box.querySelector('.check-links').before(table);
  table.textContent=t('Opening paired runs…','正在读取同种子对照…');
  const file=new URL('./records/'+pair+'.json',import.meta.url);
  let data;
  try{
    const res=await fetch(file);
    if(!res.ok)throw Error(res.status);
    data=await res.json();
    if(!data[mode]||Object.values(data).some(v=>v.length!==size*splits.length))throw Error('Release count');
  }catch{
    table.textContent=t('The recorded runs could not be loaded. You can still run the simulation.','无法读取对照记录，仍可在上方运行仿真。');
    return;
  }
  if(!table.isConnected)return;
  const keys=[...'stagm'].filter(k=>data[k]);
  const shape=['16 mm','17.6 mm','17.6 mm +'][Number(pair[0])];
  const options=(items,label)=>items.map((item,i)=>'<option value="'+i+'">'+label(item,i)+'</option>').join('');
  table.innerHTML='<div class="pf-browse"><strong>'+t('Recorded drops','落笔记录')+' · H'+pair[1]+' · '+shape+'</strong>'+
    '<label>'+t('Set','组')+' <select class="pf-band">'+options([...splits],x=>x)+'</select></label>'+
    '<label>'+t('Seed','种子')+' <select class="pf-seen"></select></label>'+
    '<button class="pf-diff" type="button">'+t('Next disagreement','下一处差异')+' →</button></div>'+
    '<table><thead><tr><th>'+t('Run','运行')+'</th><th>'+t('Hold','保持')+'</th><th>'+t('Native','原生')+'</th><th>Chrome</th>'+
    '<th>'+t('Passes on this set','本组通过数')+'</th></tr></thead><tbody></tbody></table>'+
    '<p class="pf-reading"></p>';
  const q=s=>table.querySelector(s);
  const band=q('.pf-band'),pick=q('.pf-seen'),next=q('.pf-diff'),rows=q('tbody');
  let k=seed-first;
  const mismatch=i=>data[mode][i][1]!==data[mode][i][4];
  const passes=(list,i)=>list.reduce((n,x)=>n+x[i],0);
  function result(row,i){
    const [pass,turns,floor]=row.slice(i,i+3);
    return '<td data-pass="'+pass+'"><b>'+turns.toFixed(2)+t(' turns',' 圈')+'</b><small>'+
      (floor?t('Floor ','落地 ')+(floor/200).toFixed(3)+' s':pass?t('Pass · 60 s','通过 · 60 s'):t('Fail · 60 s','未通过 · 60 s'))+'</small></td>';
  }
  function paint(){
    const set=Math.floor(k/size),base=set*size;
    band.value=String(set);
    pick.innerHTML=options(Array.from({length:size},(_,i)=>first+base+i),x=>x);
    pick.value=String(k-base);
    rows.innerHTML=keys.map(key=>{
      const series=data[key],row=series[k],batch=series.slice(base,base+size);
      const a=passes(batch,1),b=passes(batch,4);
      return '<tr data-mode="'+key+'" class="'+(key===mode?'picked':'')+'"><th scope="row">'+
        '<button type="button" aria-label="'+t('Run ','运行 ')+tag[key]+' · '+(k+first)+'">'+tag[key]+' ↗</button></th>'+
        '<td>'+row[0]*20+' ms</td>'+result(row,1)+result(row,4)+
        '<td><b>'+t('Native ','原生 ')+a+'/128</b><small>Chrome '+b+'/128</small></td></tr>';
    }).join('');
    next.disabled=!data[mode].some((_,i)=>i!==k&&mismatch(i));
    next.title=t('Look for a different verdict between native MuJoCo and Chrome for ','查找两端成败不同的开局 · ')+tag[mode];
    q('.pf-reading').textContent=t(
      'Choose a program to run this drop above. The two columns show previously measured net turns and time to floor. The arrow finds a split verdict for '+tag[mode]+'.',
      '点击程序名，在上方重跑这一局。两列分别记录实测净圈数和落地时间。「下一处差异」查找「'+tag[mode]+'」两端成败不同的开局。');
  }
  rows.onclick=e=>{
    const tr=e.target.closest('button')?.closest('tr');
    if(tr)run('fingers-'+pair+tr.dataset.mode,null,k+first);
  };
  band.onchange=()=>{k=Number(band.value)*size+k%size;paint()};
  pick.onchange=()=>{k=Number(band.value)*size+Number(pick.value);paint()};
  next.onclick=()=>{
    for(let n=1;n<data[mode].length;n++){
      const i=(k+n)%data[mode].length;
      if(mismatch(i)){k=i;paint();break}
    }
  };
  paint();
  if(!box.hidden)box.scrollIntoView({block:'nearest'});
}
