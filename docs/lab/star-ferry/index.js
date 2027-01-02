import {view} from '../program-view/view.js?v=line2';
import {guide} from './guide.js';

const local=name=>new URL(name,import.meta.url);
const archive='https://rust.ai2x.net/star-ferry/pilots/study.zip';
const up='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/docs/lab/star-ferry/pilot.js';
const selected=(n,a,b)=>Math.min(b,Math.max(a,parseInt(n,10)||0));
const visible=v=>Array.isArray(v)?v.join(' '):String(v);
const between=x=>[x,x-1,x+1].filter(j=>j>=0&&j<7);

// The pilot chooses only one lane. Dashes explain an optimal continuation
// of a lane value, with ties resolved deterministically for inspection.
function diagram(rows,lane,e,inspect,actualNN){
  const s=e?.state||{},table=e?.table||[];
  const x=i=>32+i*56, y=j=>215-j*42;
  const start=inspect??s.choice??s.proposal;
  const path=[],nodes=[];
  if(start!=null&&table[0]){
    let i=start;
    path.push(x(lane)+',259');
    for(let j=0;j<rows.length;j++){
      if(j)i=between(i).reduce((a,b)=>table[j][a]>=table[j][b]?a:b);
      nodes.push(i);path.push(x(i)+','+y(j));
    }
  }
  const teal='#8be7d2',gold='#ffd276',red='#ff8973',pathColor=inspect!=null?gold:teal;
  const label=(cx,cy,str,col,size=13)=>'<text x="'+cx+'" y="'+cy+'" text-anchor="middle" fill="'+col+'" font-size="'+size+'">'+str+'</text>';
  let bg='',fg='';
  for(let i=0;i<7;i++){
    bg+=label(x(i),13,i,i===lane?teal:'#a9bdb1');
    for(let j=0;j<rows.length;j++){
      const [star,rocks]=rows[j],cx=x(i),cy=y(j);
      const rock=rocks>>i&1,prize=star===i;
      const value=table[j]?.[i]??(e?.key==='terminal'&&j===rows.length-1?s.terminal[i]:null);
      const active=e?.j===j,hit=nodes[j]===i;
      const fill=hit?'#22564a':rock?'#392925':prize?'#433920':active?'#293f37':'#202c28';
      const border=hit?pathColor:active?'#649580':'#34433b';
      bg+='<rect x="'+(cx-26)+'" y="'+(cy-19)+'" width="52" height="38" rx="6" fill="'+fill+'" stroke="'+border+'"/>';
      if(prize)fg+='<path transform="translate('+cx+' '+(cy-7)+')" d="M0 -8 2 -2.7 8 -2.4 3.6 1.5 5 7 0 4 -5 7 -3.6 1.5 -8 -2.4 -2 -2.7Z" fill="'+gold+'"/>';
      else if(rock)fg+='<path transform="translate('+cx+' '+(cy-7)+')" d="M-7 -1 -3 -7 5 -6 8 2 2 7 -5 5Z M-6 -1 1 -3 5 -6 M1 -3 2 7" stroke="'+red+'" fill="#7f4438" stroke-width="1.2"/>';
      if(value!=null)fg+=label(cx,cy+13,value,hit?'#fff':rock?red:prize?gold:'#d8e4df',13);
    }
  }
  if(path.length){
    bg+='<polyline points="'+path.join(' ')+'" fill="none" stroke="'+pathColor+'" stroke-width="2.7" stroke-dasharray="4 3"/>';
    for(let j=0;j<nodes.length;j++){
      const cx=x(nodes[j]),cy=y(j);
      bg+='<rect x="'+(cx-13)+'" y="'+(cy-14)+'" width="26" height="30" rx="5" fill="#22564a"/>';
    }
  }
  fg+='<path transform="translate('+x(lane)+' 258)" d="M-10 6 0 -9 10 6 0 2Z" fill="'+teal+'"/>';
  if(s.choice!=null)fg+='<circle cx="'+(x(actualNN)+18)+'" cy="'+(y(0)-11)+'" fill="#b6bcff" r="4.5"/>';
  return bg+fg;
}

export function mount(context){
  const t=context.tr;
  view(context,{
    id:'star-ferry',worker:local('worker.js'),style:local('style.css'),link:archive,
    top:'<strong class="sf-title">Star Ferry</strong>'+
      '<select class="sf-route" aria-label="'+t('Test route','测试路线')+'"></select>'+
      '<select class="sf-mode" aria-label="'+t('Playback','播放方式')+'"><option>'+t('By line','逐行')+'</option><option>'+t('By turn','逐步')+'</option></select>',
    html:'<div class="sf-body"><header><strong></strong><span></span><span></span></header>'+
      '<svg class="sf-view" viewBox="0 0 400 271" role="img" aria-label="'+t('Lane values, nearest row at the bottom','各道得分，最近一排位于底部')+'"></svg>'+
      '<div class="sf-key"><span>★ '+t('Star','星星')+'</span><span>⬡ '+t('Rock','障碍')+'</span><span>▲ '+t('Start','起点')+'</span><span style="color:#b6bcff">● '+t('Net log','网络记录')+'</span></div>'+
      '<div class="sf-steps"><button></button><button></button><button></button></div>'+
      '<p class="sf-status"></p><footer><output></output><input type="range" min="1" max="30" value="1" aria-label="'+t('Inspect turn','查看步数')+'"><button></button></footer></div>',
    note:t('The browser scores five rows from recorded observations. All 600,000 decisions matched Rust in Node. The neural comparison uses a native log.',
      '浏览器根据记录的观测向前看五排。在 Node 中核对的 600,000 次决策均与 Rust 一致。神经网络结果来自原生运行记录。'),
    loading:t('Reading the pilot observations…','正在读取策略观测…'),
    traceNote:t('One cycle is one recorded turn. Select a call to inspect the lane values at that operation. Each visit to extend computes a different row.',
      '一轮对应一条观测。点击调用查看当时各道得分。每次进入 extend 都计算不同的一排。'),
    cycles:true,showInitial:true,chunk:400,seekChunk:400,
    bind(ui){
      const {$,bench}=ui,route=$('.sf-route'),mode=$('.sf-mode'),status=$('.sf-status'),foot=$('.sf-body footer');
      const grid=$('.sf-view'),header=$('.sf-body header').children,buttons=[...$('.sf-steps').children];
      const jump=foot.querySelector('button'),slider=foot.querySelector('input'),which=foot.querySelector('output');
      const query=new URLSearchParams(location.search);
      let info,current,focused=null,previous=null,delay=120;
      $('[data-version=raw]').textContent=t('Source','源码');
      $('.original-link').textContent=t('Rust archive','Rust 压缩包');
      function pick(id){
        current=info.routes.find(r=>r.id===Number(id))||info.routes[0];
        route.value=String(current.id);route.title='Seed '+current.seed;
        focused=null;
        return {route:current.id};
      }
      function sync(e){
        const url=new URL(location.href);
        url.searchParams.set('sfRoute',current.id);
        if(e){url.searchParams.set('sfTurn',e.cycle);url.searchParams.set('sfOp',e.op)}
        else{url.searchParams.delete('sfTurn');url.searchParams.delete('sfOp')}
        if(url.href!==location.href)history.replaceState(null,'',url);
      }
      const seek=n=>ui.seekTo(e=>e.cycle===n&&e.cycleEnd);
      slider.oninput=()=>seek(+slider.value);
      route.onchange=()=>{ui.start(pick(route.value));sync(null)};
      function display(e){
        if(!current)return;
        if(e!==previous)focused=null;
        previous=e;
        const turn=e?.cycle||1,s=e?.state||{},i=turn-1;
        const [lane,,,nn]=current.decisions[i],rows=current.inputs.slice(i,i+5);
        const points=current.decisions[i-(e?.cycleEnd?0:1)];
        const override=s.choice!=null&&s.choice!==s.proposal;
        const path=focused??s.choice??s.proposal;
        grid.innerHTML=diagram(rows,lane,e,focused,nn);
        header[0].textContent=t('Lane ','当前道 ')+lane+(s.choice!=null?' → '+s.choice:'');
        header[1].innerHTML=t('Rule ','规则 ')+'<b>'+(points?.[4]||0)+'</b>';
        header[2].innerHTML=t('Net log ','网络记录 ')+'<b>'+(points?.[5]||0)+'</b>';
        bench.dataset.turn=turn;bench.dataset.op=e?.op??'';
        bench.dataset.choice=s.choice??'';bench.dataset.proposal=s.proposal??'';
        slider.value=turn;which.textContent=t('Turn ','第 ')+turn+' / 30';
        const flips=current.decisions.flatMap((d,k)=>d[1]!==d[2]?[k+1]:[]);
        const target=flips.find(k=>k>turn)||flips[0]||current.decisions.findIndex(d=>d[2]!==d[3])+1;
        jump.hidden=!target;jump.textContent=(flips.length?t('Override','安全改道'):t('Split','分歧'))+' ↦ '+target;
        jump.onclick=()=>seek(target);
        buttons.forEach((b,k)=>{
          const x=lane+k-1,valid=x>=0&&x<7;
          const value=e?.table[0]?.[x],idx=s.options?.indexOf(x),level=s.safety?.[idx];
          b.disabled=!valid||value==null;
          const word=!valid?t('Edge','边界'):level==null?[t('Left','左移'),t('Hold','保持'),t('Right','右移')][k]:
            [t('Impact','碰撞'),t('Clear now','一步安全'),rows.length===1?t('Clear','安全'):t('Clear ×2','两步安全')][level];
          b.innerHTML='<span>'+word+'</span><strong>'+(valid?'L'+x+' · '+(value??'—'):'—')+'</strong>';
          b.title=t('Inspect a best continuation from lane ','查看最优后续路径，道号 ')+x;
          b.setAttribute('aria-pressed',String(focused===x));
          b.className=focused===x?'inspect':x===path?'chosen':s.safe&&!s.safe.includes(x)?'unsafe':'';
          b.onclick=()=>{ui.pause();focused=focused===x?null:x;display(e);sync(e)};
        });
        status.textContent=focused!=null?t('Preview from lane ','预览起始道 ')+focused+t(' · select again to clear',' · 再次点击取消'):
          override?t('Guard changed lane ','安全检查将第 ')+s.proposal+t(' to ',' 道改为第 ')+s.choice+t('.',' 道。'):
          e?.last?t('All 30 choices matched Rust.','30 步选择均与 Rust 一致。'):
          e?.key==='extend'?t('Scoring row ','正在计算第 ')+(e.j+1)+t(' · nearest at the bottom',' 排 · 最近一排在下方'):
          e?.key==='terminal'?t('Final lane penalty · distance from lane 3 squared','终点代价 · 与第 3 道距离的平方'):
          e?.key==='settings'||e?.key==='prizes'?'[ '+visible(s.settings)+' ]':
          s.choice!=null?t('Guard accepted lane ','安全检查通过，道号 ')+s.choice+t(' · click a lane to inspect',' · 点选道号查看路径'):
          s.proposal!=null?t('Proposed lane ','提议道号 ')+s.proposal:
          t('Read from the bottom. Dashes show a possible path.','从下向上读图，虚线表示一条可能的路径。');
        delay=mode.selectedIndex?620:e?.cycleEnd?(override?1700:420):e?.key==='extend'?145:96;
        if(e&&(!ui.playing()||e.last))sync(e);
      }
      $('.reset').addEventListener('click',()=>sync(null));
      $('.toggle').addEventListener('click',()=>{if(!ui.playing()&&previous)sync(previous)});
      return {
        files:data=>({'pilot.js':{text:data.code,link:up,title:t('pilot.js · Browser policy','pilot.js · 浏览器策略')}}),
        ready(data){
          info=data;
          for(const r of data.routes)route.add(new Option(t('Route ','路线 ')+r.id,r.id));
          return pick(query.get('sfRoute'));
        },
        landmark(){
          if(!query.has('sfTurn')&&!query.has('sfOp'))return null;
          const turn=selected(query.get('sfTurn'),1,30),op=query.has('sfOp')?selected(query.get('sfOp'),0,40):Infinity;
          return e=>e.cycle===turn&&(e.op===op||e.cycleEnd);
        },
        program:()=>({size:t('8 B settings','参数 8 B'),file:'pilot.js',lines:guide(t,info.source)}),
        value:e=>e.key==='extend'?'+'+(e.j+1)+' · '+visible(e.value):visible(e.value),
        paint:display,byLine:()=>!mode.selectedIndex,delay:()=>delay
      };
    }
  });
}
