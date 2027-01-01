// Live ink is drawn from new contact samples only. For the official score the
// plane is replaced by the actual mask returned by metrics.ink_mask in Python.
const W=400,H=300;
const rgba='#191952';

function sheet(){
  const canvas=document.createElement('canvas');
  canvas.width=W;canvas.height=H;
  return canvas;
}
function coords([x,y]){
  return [(x+.2)*1000,(.35-y)*1000];
}
function fill(c,pixels,color){
  c.fillStyle=color;
  for(const i of pixels)c.fillRect(i%W,Math.floor(i/W),1,1);
}
function deposit(c,d,prev){
  const [u,v]=coords(d),x=Math.min(399,Math.floor(u)),y=Math.min(299,Math.floor(v));
  const width=Math.max(1,Math.min(3,Math.round(d[2])));
  let px=x,py=y;
  if(prev&&d[3]-prev[3]>0&&d[3]-prev[3]<=.00201){
    const [a,b]=coords(prev);
    if((u-a)**2+(v-b)**2<=25.000001){
      px=Math.min(399,Math.floor(a));py=Math.min(299,Math.floor(b));
    }
  }
  if(px===x&&py===y){
    const t=(width-1)>>1;
    c.fillRect(x-t,y-t,width,width);
  }else{
    c.lineWidth=width;
    c.beginPath();c.moveTo(px+.5,py+.5);c.lineTo(x+.5,y+.5);c.stroke();
  }
}
function trajectory(c,paths){
  c.lineWidth=1.4;
  c.strokeStyle='#bc581d';
  for(const p of paths){
    c.beginPath();
    for(const [i,[x,y]] of p.entries()){
      if(i===0)c.moveTo(x,y);
      else c.lineTo(x,y);
    }
    c.stroke();
  }
}

export function writing(preview){
  const plane=sheet(),lines=sheet(),reference=sheet(),out=preview.getContext('2d');
  const c=lines.getContext('2d'),paper=plane.getContext('2d'),goal=reference.getContext('2d');
  let printed=0,raster=null,target=null,last=null;
  const samples=[];
  function reset(){
    printed=0;raster=target=last=null;samples.length=0;
    c.clearRect(0,0,W,H);goal.clearRect(0,0,W,H);
    paper.fillStyle='#fffdf4';paper.fillRect(0,0,W,H);
    out.clearRect(0,0,W,H);
    c.fillStyle=c.strokeStyle=rgba;
    c.lineCap='round';c.lineJoin='round';
  }
  function add(e){
    if(e.dots)samples.push(...e.dots);
    return samples.length;
  }
  function paint(s,mode,force=false){
    if(!s)return false;
    const dirty=target!==s.start||raster!==s.mask||printed!==s.count;
    if(target!==s.start){
      target=s.start;
      goal.clearRect(0,0,W,H);fill(goal,target.goal,'#9bb6b1');
    }
    if(dirty){
      if(s.mask){
        c.clearRect(0,0,W,H);fill(c,s.mask,rgba);
      }else{
        if(printed>s.count||raster){
          c.clearRect(0,0,W,H);printed=0;
        }
        for(let i=printed;i<s.count;i++)deposit(c,samples[i],samples[i-1]);
      }
      raster=s.mask;printed=s.count;
      paper.fillStyle='#fffdf4';paper.fillRect(0,0,W,H);
      paper.drawImage(lines,0,0);
    }
    if(force||dirty||last?.paths!==s.paths||last?.skeleton!==s.skeleton||last?.tip!==s.tip||last?.stage!==s.stage){
      out.fillStyle='#fcf9ee';out.fillRect(0,0,W,H);
      if(mode!=='paper')out.drawImage(reference,0,0);
      if(mode==='plan'||(mode==='both'&&!s.count)){
        if(s.paths)trajectory(out,s.paths);
        else if(s.skeleton){
          out.fillStyle='#bc581d';
          for(const [x,y] of s.skeleton)out.fillRect(x,y,1,1);
        }
      }
      if(mode!=='plan')out.drawImage(lines,0,0);
      if(s.tip&&!s.mask&&s.stage==='write'){
        const [x,y]=coords(s.tip);
        out.beginPath();out.arc(x,y,5.5,0,2*Math.PI);
        out.strokeStyle='#dc4e22';out.lineWidth=2.5;out.stroke();
      }
      last=s;
    }
    return dirty;
  }
  reset();
  return {plane,paint,add,reset};
}
