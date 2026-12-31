import {view,tag} from '../program-view/view.js?v=bx1';
import {eligible,distances} from './engine.js';
import {stage} from './scene.js';
import {display,lines} from './guide.js';

const link='https://github.com/giogio444/heuristic-learning/blob/6172f08db58723af49ecdb24c9fa491bbb4c5415/compact/baxter.cpp';
const gallery='https://github.com/LV-Robotics-Lab/awesome-heuristic-learning/blob/main/';
const format=n=>n.toLocaleString('en-US');
const cases=group=>Array.from({length:600},(_,i)=>group+String(i+1).padStart(4,'0')).filter(eligible);
const checkpoints={straight:e=>e.pos===313,check:e=>!!e.state.report||e.last,join:e=>[216,379].includes(e.pos)};
function setup(t){
  const guide=lines(t),label=new Map(guide.map(([id,name])=>[id,name]));
  const query=new URL(location.href).searchParams,source=query.get('rack')||'rack';
  const initial=source!=='demo'&&eligible(source)?source:'rack';
  const requested=Number(query.get('rackMM')),offset=initial==='rack'&&distances.includes(requested)?requested:0;
  function bind(actions){
    const {$,bench,signal}=actions;
    const group=$('.bx-group'),pick=$('.bx-item'),layer=$('.bx-layer'),angles=$('.bx-angles');
    const node=$('.bx-space'),phase=$('.bx-phase'),status=$('.bx-info'),msg=$('.bx-step');
    const jump=$('.bx-check'),direct=$('.bx-direct'),side=$('.bx-angle-table');
    let board,root,route,shown,collection=null,opts;
    const armNames=['S0','S1','E0','E1','W0','W1','W2'];
    const joints=armNames.map(title=>{
      const row=tag(side,'div','bx-angle-row');
      const field=()=>tag(row,'span','');
      const a=field(),b=field();tag(row,'b','',title);const c=field(),d=field();
      return [a,b,c,d];
    });
    function sourceUrl(c,stop){
      const u=new URL(location.href),h=u.searchParams;
      h.delete('rack');h.delete('rackMM');h.delete('bxAt');
      if(c.layout!=='rack')h.set('rack',c.layout);
      if(c.mm)h.set('rackMM',c.mm);
      if(stop)h.set('bxAt',stop);
      history.replaceState(null,'',u);
    }
    function controls(c){
      const k=c.layout==='rack'?'rack':c.layout[0];
      group.value=k;
      if(collection!==k){
        collection=k;pick.replaceChildren();
        if(k==='rack'){
          for(const mm of distances)pick.add(new Option(mm?(mm>0?'+':'')+mm+' mm':t('Original','原位'),mm));
        }else{
          for(const id of cases(k))pick.add(new Option('#'+id.slice(1),id));
        }
      }
      pick.value=k==='rack'?String(c.mm):c.layout;
      pick.setAttribute('aria-label',k==='rack'?t('Shelf offset','货架偏移量'):t('Problem number','场景编号'));
      pick.title=k==='rack'?t('Slide the rack away from the robot along the X axis','沿 X 轴平移货架，正值远离机器人'):t('MotionBenchMaker · valid start and goal pairs','MotionBenchMaker · 起点、终点均有效');
    }
    function change(c){
      sourceUrl(c);controls(c);actions.start(c,true);
    }
    group.onchange=()=>{
      const k=group.value;
      change({layout:k==='rack'?k:cases(k)[0],mm:0});
    };
    pick.onchange=()=>change(collection==='rack'?{layout:'rack',mm:+pick.value}:{layout:pick.value,mm:0});
    function seek(key){
      // Start a fresh request when the chosen decision is behind the playhead.
      const f=checkpoints[key];
      if(!opts)return;
      sourceUrl(opts,key);
      if(key==='straight'||shown?.state.report||shown?.last)actions.start(opts,false);
      actions.forwardTo(f);
    }
    jump.onclick=()=>seek('check');direct.onclick=()=>seek('straight');
    $('.bx-home').onclick=()=>board?.home();
    stage(node,signal).then(x=>{
      board=x;if(!board)return;
      board.spheres(layer.getAttribute('aria-pressed')==='true');
      if(shown&&root)board.paint(root,shown.state,route);
    }).catch(e=>{if(!signal.aborted)actions.fail(e.message)});
    layer.onclick=()=>{
      const on=layer.getAttribute('aria-pressed')!=='true';
      layer.setAttribute('aria-pressed',String(on));
      board?.spheres(on);
      if(board&&shown)board.paint(root,shown.state,route);
    };
    function drawJoints(s){
      if(side.hidden||!s?.pose)return;
      for(let j=0;j<7;j++){
        const vals=[s.pose[j],root.ends[14+j],s.pose[j+7],root.ends[21+j]];
        vals.forEach((n,k)=>{
          joints[j][k].textContent=n.toFixed(3);
          joints[j][k].title=String(n);
        });
      }
    }
    function showAngles(on){
      side.hidden=!on;angles.setAttribute('aria-expanded',String(on));
      if(on){actions.pause();drawJoints(shown?.state)}
    }
    angles.onclick=()=>showAngles(side.hidden);
    $('.bx-dismiss').onclick=()=>{showAngles(false);angles.focus()};
    side.addEventListener('keydown',e=>{if(e.key==='Escape'){showAngles(false);angles.focus()}});
    function render(e,c){
      opts=c;shown=e;
      if(!e){
        root=route=null;
        status.textContent='';msg.textContent='';phase.textContent=t('Reading poses…','读取姿态…');
        node.classList.add('bx-pending');
        delete bench.dataset.stop;
        jump.disabled=direct.disabled=true;
        return;
      }
      const {state:s,pos}=e,check=s.report;
      bench.dataset.stop=pos;bench.dataset.rack=c.layout;bench.dataset.offset=String(c.mm);
      bench.dataset.check=check?String(check.result):s.empty?'0':'';
      bench.dataset.frame=s.play?String(s.frame):'';
      node.classList.remove('bx-pending');
      jump.disabled=pos===59||pos===50||s.empty;direct.disabled=pos===313;
      if(board)board.paint(root,s,route);
      drawJoints(s);
      const report=!!check;
      const failed=s.empty||s.blocked||pos===221||pos===269;
      const solved=report&&check.result===1;
      const count=s.play?route.length/14:(s.p?.length||0)/14;
      const title=s.play?(e.last?t('Both arms at goal','双臂已到达'):t('Moving to goal','前往目标')):label.get(pos);
      phase.textContent=title;
      phase.dataset.kind=failed?'no':solved?'yes':'';
      const result=s.play?t('Segment ','第 ')+s.i+' / '+(count-1)+t('',' 段')+' · '+s.d.toFixed(2)+' / '+check.length.toFixed(2)+' rad':
        report?format(check.checks)+t(' poses checked',' 个检测姿态')+' · '+count+t(' waypoints',' 个路点'):
        pos===313?(s.contact?.hit?t('First collision at ','首次检测到碰撞 ')+(100*s.contact.fraction).toFixed(1)+'%':
          s.blocked?t('Direct route rejected','直线路径未通过'):t('No detour needed','无需绕行')):
        pos===352?t('7 joints per arm','每侧七个关节'):e.value;
      status.textContent=result;status.title=result;
      msg.textContent=s.play?(e.last?t('Path complete','已走完全程'):t('Joint interpolation','关节插值')):
        report?t('Path check','路径检查'):s.empty?t('No path','未找到路径'):
        t('Planner','规划器');
    }
    return {
      files(info){return {
        'baxter.cpp':{text:info.planner,link},
        'audit.cpp':{text:info.audit,link:gallery+'tools/baxter/audit.cpp'},
        'travel.js':{text:info.viewer,link:gallery+'docs/lab/baxter/travel.js'}
      }},
      program(){return {file:'baxter.cpp',lines:guide,size:'11,267 B'}},
      ready(info){
        const c={layout:initial,mm:offset};
        controls(c);group.disabled=pick.disabled=false;
        bench.dataset.trace=info.live?'suspend':'record';
        const how=info.live?t('C++ pauses inside the planner.','C++ 程序在搜索中暂停。'):
          t('This browser records the planner’s stops in one local run and steps through them.','当前浏览器先在本机运行规划器并记录暂停点，再逐步回看。');
        actions.note(t('Baxter searches for a path between two poses. The rings mark the goals. Red marks a rejected move. ','Baxter 在两个姿态间找路。圆环表示目标，红色表示被拒绝的动作。')+how);
        return c;
      },
      received(e){
        if(e.pos===352)root=e.state;
        if(e.pos===59||e.pos===50)route=e.state.p;
      },
      landmark(){return Object.hasOwn(checkpoints,query.get('bxAt'))?checkpoints[query.get('bxAt')]:null},
      value(e){return display(t,e.pos,e.state)},
      paint:render
    };
  }
  return {
    id:'baxter',noteId:'hl-extensions',style:new URL('style.css',import.meta.url),link,
    cycles:true,showInitial:true,followFiles:true,delay:120,chunk:16,seekChunk:1,bind,
    loading:t('Opening Baxter and the shelf planner…','正在加载 Baxter 和货架规划器…'),
    note:t('The input is a shelf and two arm poses.','输入为货架与起终姿态。'),
    traceNote:t('Stops come from the active C++ stack. The tree search shows the first sample, selected extensions and branch returns. Audit and travel are separate viewer functions.',
      '暂停点来自实际 C++ 调用栈。建树过程展示第一次采样、部分扩展和分支返回。核验和沿路径移动由页面另行执行。'),
    top:'<strong>Baxter</strong><select class="bx-group" disabled aria-label="'+t('Scene','场景')+'">'+
      ['rack','e','m','h'].map((k,i)=>'<option value="'+k+'">'+[
        t('Shelf','演示货架'),t('Easy','简单'),t('Medium','中等'),t('Hard','困难')][i]+'</option>').join('')+
      '</select><select class="bx-item" disabled aria-label="'+t('Shelf offset','货架偏移量')+'"></select>'+
      '<button class="bx-angles" aria-expanded="false">'+t('Angles','关节角')+'</button>',
    html:'<div class="bx-space bx-pending" role="img" aria-label="'+t('Baxter, its two gripper paths and the shelf. Drag to orbit.','Baxter、两只夹爪的轨迹和货架。拖动旋转视角。')+'"></div>'+
      '<div class="bx-key"><span>'+t('Left','左臂')+'</span><span>'+t('Right','右臂')+'</span><span>'+t('Goal','目标')+'</span></div>'+
      '<div class="bx-cam"><button class="bx-layer" aria-pressed="false" title="'+t('Show the 75 spheres used to check collisions','显示用于检查碰撞的 75 个球体')+'">'+t('Collision model','碰撞模型')+'</button>'+
      '<button class="bx-home" title="'+t('Reset view','重置视角')+'" aria-label="'+t('Reset view','重置视角')+'"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="7"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/></svg></button></div>'+
      '<div class="bx-foot"><div class="bx-text"><div><span class="bx-step"></span><strong class="bx-phase"></strong></div><output class="bx-info"></output></div>'+
      '<div class="bx-jump"><button class="bx-direct" disabled>'+t('Straight','直连')+'</button><button class="bx-check" disabled>'+t('Solution','看结果')+'</button></div></div>'+
      '<div class="bx-angle-table" hidden><div class="bx-angle-top">'+t('Joint angles · rad','关节角 · 弧度')+'<button class="bx-dismiss" aria-label="'+t('Close','关闭')+'">×</button></div>'+
      '<div class="bx-angle-row bx-grouped"><span>'+t('Left','左臂')+'</span><span>'+t('Right','右臂')+'</span></div>'+
      '<div class="bx-angle-row bx-labels"><span>'+t('Now','当前')+'</span><span>'+t('Goal','目标')+'</span><b></b><span>'+t('Now','当前')+'</span><span>'+t('Goal','目标')+'</span></div></div>'
  };
}
export function mount(args){return view(args,setup(args.tr))}
