import {legal,directions} from './kernel.js';
import {direction,part,number} from './trace.js';

function patternTiles(patterns){
  // Read the exact tile sets used to build the C++ lookup tables.
  const ids=patterns.split('groups[P][3][5]=')[1].split('};')[0].match(/\d+/g).map(Number);
  if(ids.length!==45)throw Error('Missing tile partitions');
  return Array.from({length:3},(_,i)=>ids.slice(i*15,i*15+15));
}
function groups(ids,selected){
  const map=Array(16).fill(-1);
  if(selected<0)return map;
  ids[selected>>1].forEach((v,i)=>{
    const t=selected%2?((v&3)<<2)|(v>>2):v;
    map[t]=Math.floor(i/5);
  });
  return map;
}
function mini(canvas,tiles,map,moved){
  const c=canvas.getContext('2d');
  const colors=['#ff9662','#9be1c0','#92baf8'];
  c.clearRect(0,0,120,120);
  tiles.forEach((tile,i)=>{
    const x=1.5+i%4*30,y=1.5+(i>>2)*30;
    c.beginPath();c.roundRect(x,y,26.5,26.5,5);
    c.fillStyle=tile?(colors[map[tile]]||'#f0dfb4'):'#131917';c.fill();
    if(!tile)return;
    if(moved===tile){c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke()}
    c.textAlign='center';c.textBaseline='middle';c.font='bold 18px system-ui';c.fillStyle='#142521';
    c.fillText(String(tile),x+13,y+13);
  });
}

function unavailable(canvas,label){
  const c=canvas.getContext('2d');
  c.clearRect(0,0,120,120);
  c.strokeStyle='#80958e';c.lineWidth=2;c.setLineDash([5,5]);
  c.beginPath();c.roundRect(6,6,108,108,9);c.stroke();c.setLineDash([]);
  c.font='600 43px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#b7c7bf';
  c.fillText(label,60,58);
}
export function boardView({panel,tr:t},patterns,inspect,pause){
  const $=q=>panel.querySelector(q);
  const ids=patternTiles(patterns),board=$('.fp-tiles'),grid=$('.fp-partitions'),band=$('.fp-breakdown');
  const pieces=Array.from({length:16},(_,tile)=>{
    const face=document.createElement('div');face.className=tile?'fp-tile':'fp-hole';
    face.innerHTML=tile?'<span>'+tile+'</span>':'<i></i>';board.append(face);return face;
  });
  const children=directions.map((dir,i)=>{
    const btn=document.createElement('button');
    btn.innerHTML='<canvas width="120" height="120"></canvas><span><b>'+direction(dir)+' '+dir+'</b><small></small><output></output></span>';
    $('.fp-siblings').append(btn);
    btn.onclick=()=>inspect(btn.dataset.jump!==undefined?Number(btn.dataset.jump):dir);
    return btn;
  });
  let chosen=-1,prev=null,current=null,info=null;
  function display(trace,s,animate){
    info=trace;current=s;
    const {score,g,node,edge,tiles,terminal}=s,{limit,run,round}=trace;
    const strongest=run.version===1?-1:score.partitions.findIndex(p=>p.sum===score.h);
    const k=chosen<score.partitions.length&&chosen>=0?chosen:strongest;
    const map=groups(ids,k);
    board.classList.toggle('fp-animate',!!(animate&&prev&&tiles.filter((v,i)=>v!==prev[i]).length===2));
    tiles.forEach((tile,i)=>{
      const face=pieces[tile];
      face.style.transform='translate('+(i%4*100)+'%,'+((i>>2)*100)+'%)';
      face.dataset.group=String(map[tile]);
      face.classList.toggle('fp-moved',tile===edge?.tile);
    });
    prev=tiles;
    board.setAttribute('aria-label',tiles.join(', '));
    const eq=$('.fp-bound');
    eq.textContent=g+' + '+score.h+(g+score.h>limit?' > ':' ≤ ')+limit;
    eq.classList.toggle('fp-cut',g+score.h>limit);
    const msg=terminal?(node.status==='goal'?t('Solved','已解出'):round.end===4e6?t('Budget reached','预算耗尽'):t('Cutoff','超过阈值')):
      s.child?direction(edge.direction)+' '+t('Blank ','空格 ')+edge.direction+' · '+t('Tile ','滑块 ')+edge.tile:
      t('Blank at ','空格在 ')+(1+(node.hole>>2))+', '+(1+node.hole%4);
    $('.fp-move').textContent=msg;$('.fp-move').dataset.goal=String(terminal&&node.status==='goal');
    $('.fp-viewcount').textContent=number(s.progress)+' / '+number(run.expanded);
    $('.fp-metric-label').textContent=run.version===1?t('Distance + conflicts','距离与冲突'):t('Partition bounds','分组下界');
    grid.classList.toggle('fp-linear',run.version===1);
    if(run.version===1){
      grid.innerHTML='<span>'+t('Moves','距离')+' <b>'+score.taxicab+'</b></span><span>'+t('Conflicts','冲突')+' <b>+'+(score.linear-score.taxicab)+'</b></span>';
      band.textContent='h = '+score.linear;
      $('.fp-caption').textContent=t('Distance plus row and column penalties.','距离加上行列冲突惩罚。');
    }else{
      if(grid.children.length!==score.partitions.length||grid.firstElementChild.tagName!=='BUTTON'){
        grid.replaceChildren();
        for(let i=0;i<score.partitions.length;i++){
          const b=document.createElement('button');
          b.onclick=()=>{pause();chosen=chosen===i?-1:i;display(info,current,false)};
          grid.append(b);
        }
      }
      score.partitions.forEach((p,i)=>{
        const b=grid.children[i];b.innerHTML=part(i)+' <b>'+p.sum+'</b>';
        b.setAttribute('aria-pressed',String(k===i));b.dataset.max=String(p.sum===score.h);
        b.title=part(i)+' · '+p.costs.join(' + ')+' = '+p.sum+' · '+p.keys.map(x=>'0x'+x.toString(16).padStart(5,'0')).join(', ');
      });
      const bank=score.partitions[k];
      band.innerHTML=bank.costs.map((n,i)=>'<b data-group="'+i+'">'+n+'</b>').join(' + ')+' = '+bank.sum;
      $('.fp-caption').textContent=chosen<0?t('Colors show the strongest partition.','颜色对应下界最强的分组。'):
        t('Viewing ','查看 ')+part(k)+t(' · maximum ',' · 最大值 ')+score.h;
    }
    $('.fp-branch-title').textContent=terminal?t('Last positions','末段棋盘'):t('Blank moves from depth ','空格走法 · 深度 ')+node.depth;
    const all=legal(node.hole);
    directions.forEach((d,i)=>{
      const b=children[i],e=node.children.find(c=>c.direction===d),pos=all.find(([dir])=>dir===d)?.[1];
      if(terminal){
        const depth=node.depth-3+i;
        const prior=trace.nodes[depth],target=b.querySelector('canvas');
        b.dataset.status=depth===node.depth?node.status:'history';
        b.dataset.jump=depth;b.disabled=!prior;
        b.setAttribute('aria-pressed',String(depth===node.depth));
        b.querySelector('b').textContent=prior?'g '+depth:'–';
        b.querySelector('small').textContent=prior?'h '+prior.h:'';
        b.querySelector('output').textContent=prior&&depth>0?direction(trace.nodes[depth-1].children.at(-1).direction):'';
        b.title=prior?t('Go to depth ','返回深度 ')+depth:'';
        if(prior)mini(target,prior.tiles,map,null);else unavailable(target,'–');
        return;
      }
      delete b.dataset.jump;
      const visited=pos!=null&&(node.seen&(1<<pos));
      const reached=visited&&pos===node.prev;
      const result=e?e.status==='goal'?t('Solution','解路径'):e.status==='cut'?t('Cutoff','剪枝'):
        e.status==='budget'?t('Limit','预算尽'):number(e.to-e.from):reached?t('Reverse','撤销'):pos!=null?t('Unvisited','未访问'):t('Wall','边界');
      b.disabled=!e;b.setAttribute('aria-pressed',String(!!e&&e===edge));
      b.querySelector('small').textContent=e?'h '+e.h2:'–';
      b.querySelector('output').textContent=result;
      b.dataset.status=e?.status||'none';
      b.title=e?direction(d)+' '+t('Tile ','滑块 ')+e.tile+' · '+number(e.to-e.from)+t(' expansions',' 次展开'):'';
      const c=b.querySelector('canvas');
      if(e)mini(c,e.state,map,e.tile);else unavailable(c,reached?'↩':pos!=null?'…':'×');
    });
  }
  return {display,reset(){chosen=-1;prev=null}};
}
