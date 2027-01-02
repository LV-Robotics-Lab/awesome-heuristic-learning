import {record,stateAt,apply,labels} from './kernel.js';

export const num=x=>Number(x).toLocaleString('en-US');
export const vertex=u=>'v'+(u+1);
const color=x=>'C'+(x+1);
const lineNames={1:'dsatur',2:'board',3:'board › Orbit::run',4:'tabu',5:'partial',6:'grasp',7:'local',8:'bands › greedy',10:'reduce'};
const files={1:'color.cpp',2:'board.hpp',3:'orbit.hpp',4:'color.cpp',5:'partial.hpp',6:'search.cpp',7:'search.cpp',8:'band.hpp',10:'color.cpp'};
export function chapters(run,t){
  const byName={1:'DSATUR',2:t('Row shifts','行平移'),3:t('Reflections','镜像对称'),4:'TabuCol',5:'PartialCol',6:'GRASP',7:t('Local search','局部搜索'),8:t('Spectral','谱筛选'),10:t('Reduce','缩小调色板')};
  const clips=run.clips.map((clip,index)=>{
    const suffix=clip.kind===1?(index?t(' · best',' · 最优'):t(' · first',' · 初始')):
      (clip.kind<=5||clip.kind===10)?' · '+clip.k+t(' colors',' 色'):' · #'+num(clip.run);
    return {...clip,label:byName[clip.kind]+suffix};
  });
  clips.push({kind:9,count:1,label:t('Answer','最终解'),run:run.starts,begin:run.steps});
  return clips;
}
export function packet(g,run,clip,index,t){
  const {kind,k}=clip,answer=kind===9,col=run.task==='color';
  const start=answer?new Int16Array(g.n).fill(-1):stateAt(g,clip,index);
  const row=answer?[]:record(clip,index);
  const [u,v,a,b,c,d,e,f,h,j,r,last]=row;
  let focus=u,affected=[u];
  const out={kind,label:clip.label,rows:[],index,clip,start,focus,affected,startAt:0};
  const add=(n,title,value,phase=0,extra='',file=files[kind])=>{
    out.rows.push({n,title,value:String(value),phase,file,packet:out,pos:out.rows.length,
      owner:'main'+(lineNames[kind]?' › '+lineNames[kind]:'')+(extra?' › '+extra:'')});
  };
  if(answer){
    out.focus=-1;out.affected=[];
    if(col){
      start.set(run.solution);
      add(138,t('Check every edge','检查所有边'),num(g.m)+' ✓',0,'legal','color.cpp');
      add(139,t('Smallest feasible palette','保留的最少颜色'),run.score,0,'colors','color.cpp');
      add(140,t('Emit vertex colors','输出各顶点的颜色'),num(g.n)+' × '+t('vertices','顶点'),0,'','color.cpp');
    }else{
      for(const i of run.solution)start[i]=0;
      add(143,t('Check all pairs','检查所有顶点对'),num(run.score*(run.score-1)/2)+' ✓',0,'has','search.cpp');
      add(144,t('Largest clique found','找到的最大团'),run.score,0,'','search.cpp');
      add(145,t('Undo the permutation','还原顶点编号'),num(g.n),0,'','search.cpp');
      add(146,t('Emit selected vertices','输出所选顶点'),[...run.solution.slice(0,4)].map(vertex).join(' ')+(run.score>4?' …':''),0,'','search.cpp');
    }
    out.end=start;return out;
  }
  const final=start.slice();apply(g,final,kind,row);out.end=final;
  if(kind===1){
    add(32,t('Place the next vertex','给下个顶点着色'),(e+1)+' / '+g.n);
    add(35,t('Saturation and open neighbors','相邻颜色数与未着色邻点'),a+' × '+g.n+' + '+b+' = '+c);
    add(39,t('First available color','首个可用颜色'),color(v));
    add(40,t('Assign this vertex','给选中的顶点着色'),vertex(u)+' ← '+color(v),1);
    add(41,t('Examine its neighbors','检查相邻顶点'),num(g.adj[u].length),1);
    if(b)add(42,t('Reduce open degrees','更新剩余度数'),b+' × −1',1);
  }
  if(kind===2){
    add(50,t('Test this palette','尝试颜色数'),k);
    add(51,t('Shift each row by two','每行平移两格'),'('+b+' + 2 × '+a+') % '+d+' = '+v,1);
    if(index===clip.count-1)add(52,t('Accept the legal coloring','接受合法着色'),num(g.m)+' ✓',1,'legal');
  }
  if(kind===3){
    const emit=[u,a,b,c];
    out.affected=emit.filter(x=>x>=0);out.focus=out.affected[0]??-1;
    add(35,t('Read a solved orbit','读取已找到的对称轨道'),'z '+v/4+' · r '+d);
    add(36,t('Read its column','读取列号'),e);
    for(let m=0;m<4;m++){
      const title=[t('Place','落点'),t('Reflect horizontally','水平镜像'),t('Reflect vertically','垂直镜像'),t('Reflect twice','双轴镜像')][m];
      add(37+m,title,(emit[m]<0?t('Outside crop','裁切范围外'):vertex(emit[m]))+' ← '+color(v+m),m+1);
    }
    if(index===clip.count-1){
      add(42,t('Return the square','返回方阵'),f+' × '+f+' · '+num(h)+t(' calls',' 次调用'),4);
      add(58,t('Map back to the board','映射回输入图'),j+' × '+j,4,'','board.hpp');
    }
  }
  if(kind===4){
    add(82,t('Tabu search iteration','禁忌搜索迭代'),num(d)+' · '+num(b)+t(' conflicts',' 冲突'));
    add(88,t('Change in conflicts','冲突数变化'),h+' − '+f+' = '+c);
    add(95,t('Count the move','记录这一步'),num(clip.begin+index+1));
    add(96,t('Read the previous color','读取原颜色'),vertex(u)+' · '+color(a));
    add(97,t('Forbid an early return','暂时禁止改回'),color(a)+' → '+num(e));
    add(98,t('Recolor the vertex','更新顶点颜色'),vertex(u)+' ← '+color(v),1);
    add(100,t('Update conflicts','更新冲突总数'),b+' '+(c<0?'−':'+')+' '+Math.abs(c)+' = '+(b+c),1,'update');
    add(101,t('Best in this attempt','本轮最佳冲突数'),Math.min(j,b+c),1);
  }
  if(kind===5){
    const removed=g.adj[u].filter(i=>start[i]===v);out.affected=[u,...removed];
    add(11,t('Uncolored pool','未着色集合'),num(b));
    add(17,t('Members to eject','需要移出的顶点'),removed.length);
    add(25,t('Select a free vertex','取出未着色点'),vertex(u));
    add(26,t('Tabu horizon','禁忌截止步'),num(e));
    add(27,t('Assign one color','分配颜色'),vertex(u)+' ← '+color(v),1);
    if(removed.length)add(31,t('Uncolor its blockers','移出冲突邻点'),removed.slice(0,3).map(vertex).join(' ')+(removed.length>3?' …':''),2);
    add(35,t('Update the best pool size','更新最少未着色数'),Math.min(f,b-1+removed.length),2);
  }
  if(kind===6){
    if(index===0){
      add(43,t('Start over','重新开始'),'#'+num(clip.run),0,'reset');
      add(44,t('Shortlist width','候选数上限'),k);
      add(45,t('Random start','随机起点'),vertex(u),1,'push');
    }else{
      add(47,t('Keep common neighbors','保留共同邻点'),b);
      add(50,t('Degree inside this set','候选集内度数'),e);
      add(51,t('Break ties at random','随机打破平局'),e+' × 1024 + '+f);
      add(59,t('Draw from the shortlist','从短名单抽取'),(d+1)+' / '+Math.min(b,k)+' · '+vertex(u),1,'push');
    }
  }
  if(kind===7){
    add(79,t('Can a vertex join directly?','有可直接加入的顶点吗？'),d?'C₀':'C₁',0,'candidates');
    add(81,t('Inspect allowed vertices','遍历候选点'),t('Tied · ','并列 · ')+b,0,'each');
    add(83,t('Minimum penalty','最低惩罚'),vertex(u)+' · '+num(a),0,'each');
    if(v>=0){
      out.affected=[u,v];
      add(88,t('Locate the only blocker','定位唯一冲突点'),vertex(v),0,'has');
      add(89,t('Remove it','移出冲突点'),vertex(v),1);
      add(90,t('Block its return until','禁止返回至'),num(f),1);
    }
    add(92,t('Grow the clique','加入团'),vertex(u),2,'push');
  }
  if(kind===8){
    add(23,t('Locate the spectral band','定位特征值区间'),num(last));
    add(26,t('Project onto this window','投影到这个窗口'),e+' … '+(e+d-1));
    add(30,t('Root in the projection','投影根顶点'),vertex(f)+' · '+(h+1)+' / 32');
    add(39,t('Shortlist size','候选数'),b);
    if(a>0)add(59,t('Purification pass','重排序轮次'),a);
    add(45,t('Test pairwise edges','检查是否两两相连'),vertex(u)+' · '+(c-1)+' ✓');
    add(46,t('Accept this member','接受新成员'),vertex(u),1,'push');
  }
  if(kind===10){
    if(u<0){
      add(50,t('Previous palette','上个调色板'),a);
      add(54,t('Retain color classes','保留颜色类别'),b);
      add(55,t('Reset or trim','清空或裁减'),c?t('Restart','重启'):t('Trim','裁减'),1);
    }else{
      add(57,t('Unassigned vertex','未着色点'),vertex(u));
      add(59,t('Conflicting neighbors','冲突邻点数'),d);
      add(60,t('Minimize conflicts','最少冲突'),color(v));
      add(61,t('Assign color','分配颜色'),vertex(u)+' ← '+color(v),1);
    }
  }
  if(kind>=6&&kind<=8){
    add(25,t('Clique size','当前团大小'),c,2,'push','search.cpp');
    add(24,t('Size vs final result','与最终大小比较'),c+' / '+run.score,2,'push › save','search.cpp');
  }
  return out;
}

export function visible(packet,line){
  const {kind,rows,clip,index,start,end}=packet;
  const phase=rows[line].phase;
  if(!phase)return start;
  const r=kind===9?null:record(clip,index);
  if(kind===3&&phase<4){
    const x=start.slice(),ids=[r[0],r[2],r[3],r[4]];
    ids.slice(0,phase).forEach((id,i)=>{if(id>=0)x[id]=r[1]+i});
    return x;
  }
  if(kind===5&&phase===1){
    const x=start.slice();x[r[0]]=r[1];return x;
  }
  if(kind===7&&phase===1){
    const x=start.slice();x[r[1]]=-1;return x;
  }
  return end;
}
