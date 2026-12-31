import {base,pairs,runner,setting} from './options.js';

const show=(el,text)=>{if(el.textContent!==text)el.textContent=text};
const num=(x,n=3)=>x==null?'—':x.toFixed(n);
const format=values=>values==null?'—':'['+values.join(', ')+']';
const millis=k=>k==null?'—':String(k*5)+' ms';
const versions=['base','v1','v2'];
const suffix=v=>v==='base'?'-base':v==='v1'?'-v1':'';
const series=[
  [1,128,108,107,7,8],[2,1024,806,826,100,80],[3,1024,816,982,166,0],
  [4,1024,994,1011,17,0],[5,1024,1011,1019,8,0],[6,1024,1017,1020,3,0]
];

export function rulfControls(search,t,svg){
  const cfg=setting(search.get('grip'));
  if(!cfg)return null;
  if(!document.querySelector('link[data-rulf]')){
    const link=document.createElement('link');
    link.rel='stylesheet';link.href=new URL('./style.css',import.meta.url);
    link.dataset.rulf='';document.head.append(link);
  }
  const selected=Number(search.get('seed'));
  const [pair,seed]=pairs.find(row=>row[1]===selected)||pairs[0];
  const {menu,grip,version}=cfg;
  const names=[t('R5','第5轮'),t('R6 v1','第6轮 v1'),t('R6 v2','第6轮 v2')];
  const head='<label class="seed rulf-pair"><span>'+t('Pair','配对')+'</span><select aria-label="'+t('Published pair','作者公开开局')+'">'+
    pairs.map(([label,id])=>'<option value="'+id+'"'+(id===seed?' selected':'')+'>'+label+'</option>').join('')+'</select>'+svg('down')+'</label>'+
    '<div class="start-method rulf-method" role="group" aria-label="'+t('Controller','控制器')+'">'+versions.map((v,i)=>
      '<button data-controller="'+v+'" type="button" aria-pressed="'+(version===v)+'">'+names[i]+'</button>').join('')+'</div>';
  const jump='<button class="load-decision rulf-jump" type="button" title="'+
    t('Run from release to the handoff, or to first contact if there is no handoff',
      '由开局重算至换招。若不换招，停在首次接触')+'">'+svg('step')+'<span>'+
    t('Switch or touch','换招或接触')+'</span></button>'+
    '<section class="rulf-chart"><div><b></b><span></span></div>'+
    '<svg viewBox="0 0 225 40" preserveAspectRatio="none" aria-hidden="true" style="display:none">'+
    '<path class="rulf-axis" d="M0 36H225M0 19H225M112 2V38"/><path class="rulf-curve"/><circle r="2.5"/></svg><small></small></section>';

  let markSource=()=>{};
  function originals(raw,scroller,task){
    const files=task.guide.sources;
    let offset=0;
    const bodies=files.map(([key,length])=>{
      const body=task.raw.slice(offset,offset+length);offset+=length+2;return body;
    });
    const list=document.createElement('select');
    list.setAttribute('aria-label',t('Python source file','Python 源文件'));
    list.className='rulf-files';
    files.forEach(([file],i)=>{
      const name=file==='start.py'?t('start.py · built locally','start.py · 本地生成'):
        file.split('/').at(-1)+(file.endsWith('/menu.py')?' · '+(version==='v1'?'v1':'v2'):'');
      list.add(new Option(name,String(i)));
    });
    const span=document.createElement('span');
    const link=raw.querySelector('a'),copy=raw.querySelector('button');
    raw.firstChild.replaceWith(span);
    raw.prepend(list);
    let previous,active=null,parts=[];
    function point(ln){
      if(!parts.length||!ln){active?.classList.remove('rulf-on');active=null;return}
      const line=parts[ln-1];
      if(!line||active===line)return;
      active?.classList.remove('rulf-on');
      active=line;active.classList.add('rulf-on');
      const box=scroller.getBoundingClientRect(),rect=line.getBoundingClientRect();
      if(rect.top<box.top+40||rect.bottom>box.bottom)scroller.scrollTop+=rect.top-box.top-box.height*.35;
    }
    function change(){
      const index=Number(list.value);
      span.replaceChildren();active=null;parts=[];
      const file=files[index][0];
      if(index===0){
        parts=bodies[0].split('\n').map((s,i)=>{
          const e=document.createElement('span');
          e.dataset.ln=i+1;e.textContent=s;
          if(i)span.append('\n');
          span.append(e);return e;
        });
      }else span.textContent=bodies[index];
      if(link)link.href=runner+(file==='start.py'?'UPSTREAM.md':file);
      if(copy){
        copy.textContent=t('Copy file','复制该文件');
        copy.onclick=async()=>{
          try{await navigator.clipboard.writeText(bodies[index]);copy.textContent=t('Copied','已复制')}
          catch{const range=document.createRange();range.selectNodeContents(span);getSelection().removeAllRanges();getSelection().addRange(range)}
        };
      }
      scroller.scrollTop=0;point(previous);
    }
    list.onchange=change;
    change();
    markSource=ln=>{previous=ln;point(ln);return Number(list.value)===0};
  }

  function mount(q,change,checkpoint){
    const url=new URL(location.href);
    url.searchParams.set('seed',String(seed));url.searchParams.delete('phase');
    if(url.href!==location.href)history.replaceState(null,'',url);
    const variant=q('.pen-grip select'),pick=q('.rulf-pair select');
    const jumpTo=q('.rulf-jump'),jumpText=jumpTo.querySelector('span');
    const chart=q('.rulf-chart'),top=chart.querySelector('b'),value=chart.querySelector('span'),note=chart.querySelector('small');
    const svg=chart.querySelector('svg'),path=chart.querySelector('.rulf-curve'),dot=chart.querySelector('circle');
    show(q('.stage-head strong'),'Rulf');
    show(q('.program-size'),t('Full state','全状态'));
    show(q('.blurb'),t('Rulf uses simulator state and the known diameter. The hand waits while a separate world tests moves. Try round five and both round-six menus on the same pair.',
      'Rulf 可读取完整仿真状态和笔径。主场景的手保持静止，副本先试动作。可在同一开局对照第五轮和第六轮两版菜单。'));
    const evidence=q('.phase-link');
    evidence.href=base+'experiments/README.md';evidence.target='_blank';evidence.rel='noopener noreferrer';
    show(evidence,t('Six rounds ↗','六轮记录 ↗'));
    q('.original-link').href=runner+'physics.py';
    for(const v of versions)q('[data-controller="'+v+'"]').onclick=()=>{if(v!==version)change(menu+suffix(v),null,pick.value)};
    variant.value=menu;
    variant.onchange=()=>variant.value.startsWith('rulf')?
      change(variant.value+suffix(version),null,pick.value):change(variant.value);
    pick.onchange=()=>change(grip,null,pick.value);
    jumpTo.onclick=checkpoint;
    function curve([n,stride,z],failed){
      const visible=z.map((height,i)=>[2+221*Math.min(n,i*stride)/192,Math.max(2,36-height/16)]);
      const end=visible.at(-1);
      path.setAttribute('d','M'+visible.map(x=>x.join(' ')).join('L'));
      dot.setAttribute('cx',String(end[0]));dot.setAttribute('cy',String(end[1]));
      chart.classList.toggle('dropping',failed);
    }
    return ({rulf:r})=>{
      if(!r)return;
      const {action:a}=r;
      const moving=r.step>0||a==='write',preview=!moving&&!!r.curve&&['project','sense','menu','original','single','bridge'].includes(a);
      svg.style.display=preview?'block':'none';
      if(preview)curve(r.curve,a==='single'||a==='bridge'?r.hit>0:r.predicted.floor>0);
      chart.classList.toggle('selected',!!r.plan);
      const title=t('Full state','全状态');
      let titleText=title,out=pair,detail=t('Live hand · 50 Hz','主场景 · 50 Hz');
      if(moving){
        titleText=r.floor?t('Floor','落地'):r.score?t('Finished','已结束'):r.switched?t('Switched','已换招'):r.plan?t('First move','第一段'):t('Live motion','执行中');
        out=t('Phase ','相位 ')+r.phase;
        detail=r.switched||r.plan?t('Switch ','换招 ')+millis(4*r.cut)+(a==='switch'?'':' · Δ '+r.pulse):
          t('State checks ','状态检查 ')+r.checks;
        if(r.floor)out=millis(r.floor);
        if(r.score)detail=t('Interventions ','干预次数 ')+r.score.actions.length;
      }else if(a==='request'||a==='picked'){
        titleText=t('Single moves','单动作');out=(r.valid||0)+' / '+r.singles;
        detail=a==='request'?(r.request?t('Test a handoff','尝试组合动作'):t('No handoff needed','无需换招')):t('Eligible moves','合格动作数');
      }else if(a==='screen'){
        titleText=t('Two moves','组合动作');out=String(r.planSize);
        detail=r.screen?t('Plans to screen','待检查方案'):t('No first move clears 520 ms','均未撑过 520 毫秒');
      }else if(a==='choose'||a==='first'){
        titleText=t('Chosen plan','选中方案');out=r.chosen<0?'—':'#'+r.chosen;
        detail=r.plan?t('Switch at ','换招时刻 ')+millis(r.plan[1]*4):t('Keep previous motion','维持原动作');
      }else if(a==='bridge'||a==='single'){
        titleText=a==='bridge'?t('Two moves','组合动作'):t('Single move','单动作');
        out=a==='bridge'?r.tested+' / '+r.planSize:r.singles+' / '+r.depth;
        detail=t('z · 960 ms · ','高度 960 ms · ')+(r.hit>0?t('floor ','落地 ')+millis(r.hit):t('no drop','未落地'));
      }else if(r.predicted){
        titleText=t('Preview','预演');out=r.mode||pair;
        detail=t('z · 960 ms · ','高度 960 ms · ')+(r.predicted.floor>0?t('floor ','落地 ')+millis(r.predicted.floor):t('no drop','未落地'));
      }else if(r.eye)detail=t('Reading at release','松笔时读数');
      show(top,titleText);show(value,out);show(note,detail);
      jumpTo.classList.toggle('chosen',!!r.switched||!!r.contact);
      show(jumpText,r.plan?t('Switch ','换招 ')+millis(4*r.plan[1]):
        r.contact?t('Touch ','接触 ')+millis(r.contact):version==='base'?t('First touch','首次接触'):t('Switch or touch','换招或接触'));
      if(!q('.compact').hidden){
        const initial=markSource(r.line);
        show(q('.watch output'),initial&&r.line?'physics.py · L'+r.line:'Python');
      }
    };
  }

  function inspect(task,intro,annotate){
    const panel=document.createElement('div');
    panel.className='rulf-inspect';
    const names=t(['Pair','One move','Two moves','Selected','Target / actual'],
      ['开局','单动作','组合动作','选中','目标 / 实测']);
    const headings=t(['Round','Before','After','Gains','Losses'],['轮次','此前','此后','新增','退步']);
    panel.innerHTML='<dl>'+names.map(s=>'<dt>'+s+'</dt><dd></dd>').join('')+'</dl>'+
      '<details><summary>'+t('Six published paired tests','六轮配对评测')+'</summary><table><thead><tr>'+headings.map(x=>'<th>'+x+'</th>').join('')+
      '</tr></thead><tbody>'+series.map(([r,n,before,after,gain,loss])=>
        '<tr><th>'+r+'</th><td>'+before+'/'+n+'</td><td>'+after+'/'+n+'</td><td>+'+gain+'</td><td>−'+loss+'</td></tr>').join('')+
      '</tbody></table><p>'+t('Each round uses different starts. Both diameters must pass. The first two rounds used one reading. Full state starts at round three. Only rounds five and six have runnable controllers here, for three examples chosen after evaluation.',
        '各轮使用不同的开局。每对必须两种笔径都通过。前两轮只观测一次，第三轮起才使用完整状态。此处能运行第五、六轮的程序，只覆盖评测后选出的三组示例。')+' <a href="'+
        base+'experiments/results.csv" target="_blank" rel="noopener noreferrer">CSV ↗</a></p></details></div>';
    intro.append(panel);
    const rows=panel.querySelectorAll('dd');
    return (state,all,...rest)=>{
      annotate(state,all,...rest);
      const r=state.rulf;
      if(!r||!all)return;
      show(rows[0],r.pair+' · '+cfg.mm+' mm · '+r.seed);
      show(rows[1],r.singles?r.singles+' / '+r.depth+'  '+format(r.single):'—');
      show(rows[2],r.planSize==null?'—':r.tested+' / '+r.planSize+t(' · eligible ',' · 合格 ')+r.eligible);
      show(rows[3],r.plan?'#'+r.chosen+'  '+format(r.plan):r.chosen===-1?t('None','无'):'—');
      show(rows[4],'q₁₇  '+num(r.target)+' / '+num(r.angle)+' rad');
    };
  }
  return {grip,menu,head,jump,mount,originals,inspect};
}
