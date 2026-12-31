import {moves,names,trials,normalize} from './options.js';
import reference from './reference.js';
import pin from './pin.js';

const upstream='https://github.com/CyberOrigin2077/CyberStudio/blob/'+pin.ref+'/CyberAgent/tools/physics/';
const fix=(x,n=3)=>x==null?'—':x.toFixed(n);
const put=(el,x)=>{if(el.textContent!==x)el.textContent=x};
const option=(key,label,selected)=>'<option value="'+key+'"'+(selected===key?' selected':'')+'>'+label+'</option>';

export function setTrial(url,options){
  const {move,trial}=normalize(options);
  if(move!=='spin')url.searchParams.set('dexMove',move);
  if(trial!=='rest')url.searchParams.set('dexTrial',trial);
}

function follow(root,t){
  const raw=root.querySelector('.compact'),pane=root.querySelector('.scrollcode');
  const out=root.querySelector('.watch output'),marks=globalThis.CSS?.highlights;
  let node,starts,last;
  function clear(){marks?.delete('cy-line')}
  clear();
  return s=>{
    if(raw.hidden||!raw.firstChild||!s.python){
      if(node){node=null;last=0;clear()}
      return;
    }
    const text=raw.firstChild;
    if(node!==text){
      node=text;last=0;starts=[0];
      for(let i=0;i<text.length;i++)if(text.data[i]==='\n')starts.push(i+1);
    }
    const line=s.python;
    put(out,'inhand.py · L'+line);
    if(line===last)return;
    last=line;
    if(!starts[line])return;
    const r=document.createRange();
    r.setStart(text,starts[line-1]);r.setEnd(text,starts[line]-1);
    if(marks)marks.set('cy-line',new Highlight(r));
    const a=r.getBoundingClientRect(),b=pane.getBoundingClientRect();
    if(a.bottom>b.bottom-8||a.top<b.top+8)pane.scrollTop+=a.top-b.top-.30*b.height;
  };
}

export function menu(head,query,t){
  const options=normalize({move:query.get('dexMove'),trial:query.get('dexTrial')});
  const {move,trial,entry}=options;
  const [nativeTurns,nativeLean,nativeAir,nativeLost,nativePass]=reference[move][trial];
  const items=trials(move,t);
  const sample=items.find(r=>r.key===trial);
  const list=[true,false].map(core=>'<optgroup label="'+(core?t('Entry checks','入选测试'):t('Extra conditions','扩展条件'))+'">'+
    items.filter(r=>!!r.entry===core).map(r=>option(r.key,r.name,trial)).join('')+'</optgroup>').join('');
  const digits=t(['Thumb','Index','Middle','Ring','Little'],['拇','食','中','无名','小']);
  const jointLabels=digits.flatMap((name,i)=>Array.from({length:i===0?5:4},(_,j)=>name+' '+(j+1)));
  const choices=moves.map((name,i)=>option(name,names(t)[i],move)).join('');
  const select=(cls,label,inner)=>'<select class="cy-'+cls+'" aria-label="'+label+'">'+inner+'</select>';
  const button=(cls,value,label)=>'<button type="button" class="cy-'+cls+'" data-cy-tab="'+value+'">'+label+'</button>';
  const tabs=t(['Bytes','Radians','Test','Source'],['字节','弧度','测试','原文']);
  const tabKeys=['bytes','radians','result','files'];
  const overlay='<div class="cy-controls">'+select('move',t('Object','物体'),choices)+
    select('trial',t('Test condition','测试条件'),list)+button('inspect','bytes','63 B')+button('report','result',t('Test','测试'))+'</div>'+
    '<div class="cy-touch" title="'+t('Solver contact at the palm or finger, last measured step','求解器上一次测得的手掌与手指接触')+'">'+
      [t('Palm','掌'),...digits].map((x,i)=>'<i title="'+x+'">'+(i||t('P','掌'))+'</i>').join('')+'</div>'+
    '<output class="cy-diff" hidden></output>'+
    '<div class="cy-angles">'+select('joint',t('Finger joint','手指关节'),option('-1',t('Wave','波形'),'-1')+
      jointLabels.map((label,i)=>option(String(i),label,'-1')).join(''))+'<output></output></div>'+
    '<section class="cy-sheet" hidden aria-label="'+t('Parameters and tests','参数和用例')+'">'+
    '<div class="cy-tabs">'+tabs.map((v,i)=>button('tab',tabKeys[i],v)).join('')+
    '<button class="cy-close" type="button" aria-label="'+t('Close','关闭')+'">×</button></div>'+
    '<div class="cy-scroll" tabindex="0"><div class="cy-matrix">'+
    '<table><thead><tr>'+[t('Joint','关节'),t('Bias','偏置'),'sin','cos',t('Cmd','指令'),t('Pose','实角')].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead>'+
    '<tbody>'+jointLabels.map((title,i)=>'<tr><th><button type="button" data-joint="'+i+'">'+title+'</button></th><td></td><td></td><td></td><td></td><td></td></tr>').join('')+'</tbody></table></div>'+
    '<div class="cy-result"><p class="cy-case"></p><table><thead><tr><th></th><th>'+t('Browser','浏览器')+'</th><th>'+t('Native','本机 Python')+'</th></tr></thead>'+
    '<tbody>'+t(['Signed turns','Peak tilt','No contact','Lost at','Verdict'],['有向圈数','最大倾角','无接触时间占比','脱手时刻','判定'])
      .map(label=>'<tr><th>'+label+'</th><td></td><td></td></tr>').join('')+'</tbody></table>'+
    '<p class="cy-test-note"></p><p class="cy-test-stats"></p></div>'+
    '<div class="cy-files">'+select('file',t('Original file','原始文件'),['controller','rig','xml'].map((k,i)=>
      option(k,[move+'.json','rig.py','cyberdex/right.xml'][i],'controller')).join(''))+
      '<a target="_blank" rel="noopener noreferrer">'+t('View upstream','原文链接')+' ↗</a><pre></pre></div></div>'+
    '<p class="cy-key"></p></section>';
  const note=t('CyberDex · 63 parameter bytes drive 21 joints from the clock. Aqua marks fingers in contact. Pick a joint to see its target and actual angle. Test compares this simulation with native Python.',
    'CyberDex · 63 字节参数按时钟驱动 21 个关节。青绿色标记接触手指。选中关节可看目标角和实际角，“测试”可对照本机 Python 结果。');
  function bind(root,switchHand){
    const q=k=>root.querySelector('.cy-'+k);
    const selectMove=q('move'),selectTrial=q('trial'),joint=q('joint'),out=q('angles').querySelector('output');
    const sheet=q('sheet'),scroll=q('scroll'),file=q('file');
    const dots=[...q('touch').children];
    const rows=[...q('matrix').querySelectorAll('tbody tr')];
    const resultRows=[...q('result').querySelectorAll('tbody tr')];
    const raw=follow(root,t);
    const label=x=>x==null?t('Pending','待判定'):x?t('Pass','通过'):t('Fail','未通过');
    const lost=x=>x==null?'—':fix(x)+' s';
    const pct=x=>fix(100*x,2)+'%';
    const native=[fix(nativeTurns,4),fix(nativeLean,2)+'°',pct(nativeAir),lost(nativeLost),label(nativePass)];
    let current,info,tab,bytesFromFile;
    const onChange=()=>switchHand('cyberdex',null,{move:selectMove.value,trial:selectTrial.value});
    selectMove.onchange=selectTrial.onchange=onChange;
    function original(){
      if(!info)return;
      const path={controller:'cyberdex/inhand/'+move+'.json',rig:'rig.py',xml:'cyberdex/right.xml'}[file.value];
      const box=q('files');
      box.querySelector('a').href=upstream+path;
      put(box.querySelector('pre'),info[file.value]);
    }
    file.onchange=()=>{original();scroll.scrollTop=0};
    function sheetRows(s){
      if(sheet.hidden)return;
      if(tab==='result'){
        const metrics=[fix(s.turns,4),fix(s.maxLean,2)+'°',pct(s.result?.no_contact??s.air),lost(s.lost),label(s.passed)];
        resultRows.forEach((r,i)=>{put(r.children[1],metrics[i]);put(r.children[2],native[i])});
        put(q('test-stats'),s.step+' / 10000 · '+t('Mean deepest contact ','平均最大穿透 ')+
          (s.sample?fix(s.mean*1000)+' mm':'—')+' · '+t('Peak drift ','最大偏移 ')+(s.assessed?fix(1000*s.far,1)+' mm':'—'));
      }else if(tab!=='files'){
        const bytes=tab==='bytes';
        const data=bytes?(s.bytes||bytesFromFile):s.weights;
        rows.forEach((r,j)=>{
          r.classList.toggle('cy-active',j===Number(joint.value));
          for(let a=0;a<3;a++){
            const v=data?.[j+21*a];put(r.children[a+1],v==null?'—':bytes?String(v):fix(v));
          }
          put(r.children[4],fix(s.ctrl[j]));
          put(r.children[5],fix(s.q[j]));
        });
      }
    }
    function paint(s){
      current=s;
      if(s.info){
        info=s.info;
        bytesFromFile=JSON.parse(info.controller).bytes.match(/../g).map(h=>parseInt(h,16));
      }
      const j=Number(joint.value);
      if(j===-1){
        joint.title='';
        put(out,s.phase==null?t('8 rad/s · open loop','8 rad/s · 开环'):'sin '+fix(s.s,2)+' · cos '+fix(s.c,2));
      }else{
        put(out,(s.target?t('Next ','待发 '):'')+fix(s.target?.[j]??s.ctrl[j])+' → '+fix(s.q[j])+' rad');
        joint.title=info.names[j];
      }
      for(let i=0;i<dots.length;i++)dots[i].classList.toggle('cy-on',s.step===s.sample&&!!(s.bits&(i?8<<i:4)));
      const diff=q('diff');
      diff.hidden=s.passed==null||s.passed===nativePass;
      if(!diff.hidden)put(diff,t('Native ','本机 ')+label(nativePass)+' · '+t('Browser ','浏览器 ')+label(s.passed));
      sheetRows(s);raw(s);
    }
    function show(key){
      tab=key;sheet.hidden=false;
      q('matrix').hidden=key==='result'||key==='files';
      q('result').hidden=key!=='result';q('files').hidden=key!=='files';
      root.querySelectorAll('[data-cy-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.cyTab===key)));
      if(key==='files')original();
      if(key==='result'){
        const begin=info?.offset?.map(x=>fix(x*1000,2)).join(', ');
        const input=options.draw?(move==='knob'?t(' · Wrist −Δ',' · 腕部 −Δ'):t(' · Object +Δ',' · 物体 +Δ'))+' · Δ ('+begin+') mm':'';
        put(q('case'),(entry?t('Entry','入选'):t('Extra','扩展'))+' · '+sample.name+input);
        const mode=trial==='rest'?(move==='knob'?t(' Mean depth below 1.5 mm.',' 平均深度低于 1.5 毫米。'):
          t(' Mean depth below 1.5 mm. Less than 5% time without contact.',' 平均深度低于 1.5 毫米，无接触时间低于 5%。')):'';
        const criterion=move==='roll'?t('Either direction. ','方向不限。'):'';
        const lean=move==='roll'||move==='cube'?t(' Peak tilt ≤ 20°.',' 最大倾角 ≤ 20°。'):'';
        put(q('test-note'),criterion+t('Keep the object and turn ≥ 2 times in 20 s.','保持物体，20 秒内至少转两圈。')+lean+mode+
          (move==='knob'?t(' A bearing keeps the knob in place.',' 旋钮由轴承固定。'):'')+
          (trial.startsWith('grow-')?t(' Size changes the radius or cube half-edge.',' 改变的是半径或方块半边长。'):''));
      }
      put(q('key'),key==='result'?t('Native is a completed MuJoCo 4.2.0 run. Contacts can diverge across builds.',
        '本机列为 MuJoCo 4.2.0 完整复测结果，接触轨迹可因编译环境而异。'):key==='files'?
        t('CyberStudio, by CyberOrigin · Original file','CyberStudio · CyberOrigin 原始文件'):
        t('Tap a joint to inspect it. Cmd is the raw target and Pose is the simulated angle in radians.',
          '点击关节高亮。指令为限幅前目标，实角为仿真结果，单位均为弧度。'));
      if(current)sheetRows(current);
      scroll.scrollTop=0;
    }
    function hide(){
      sheet.hidden=true;
      root.querySelectorAll('[data-cy-tab]').forEach(b=>b.setAttribute('aria-pressed','false'));
    }
    for(const b of root.querySelectorAll('[data-cy-tab]'))b.onclick=()=>tab===b.dataset.cyTab&&!sheet.hidden&&!sheet.contains(b)?hide():show(b.dataset.cyTab);
    q('close').onclick=hide;
    root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sheet.hidden){e.stopPropagation();hide();q('inspect').focus()}});
    joint.onchange=()=>{if(current)paint(current)};
    for(const b of root.querySelectorAll('[data-joint]'))b.onclick=()=>{
      joint.value=b.dataset.joint;joint.dispatchEvent(new Event('change'));
      hide();joint.focus();
    };
    return frame=>paint(frame.cyber);
  }
  return {head,options,overlay,bind,size:'63 B',note,liveSource:true};
}
