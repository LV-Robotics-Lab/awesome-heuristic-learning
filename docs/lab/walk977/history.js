// Store one immutable cycle per physics tick plus a short open cycle while
// stepping. A history is bound to one generator. Reset discards every frame.
export function historyOf(init){
  const cycles=[],trail=[],pushes=[];
  let count=0,steps=0,time=0,com=init.center,body=init.body,force=0,contact=init.points;
  let open=null,done=false,cached;
  let clipped='',negative='',touch='',phase='';
  function commit(){
    if(!open)return;
    open.saved=JSON.stringify(open.rows);
    open.rows=null;
    open=null;
  }
  function begin(){
    commit();
    open={at:count,tick:steps,time,com,body,force,contact,rows:[],focus:-1,score:-1};
    cycles.push(open);
  }
  function focus(priority){
    // Choose an actual visit when the live step contains a change in contact,
    // actuator saturation, force sign or foot phase. Never alter event order.
    if(open.score<priority){open.focus=count;open.score=priority}
  }
  function add(row){
    const [op,a]=row;
    if(op==='sample'||op==='params')begin();
    if(op==='sample'){
      contact=a[1];
      const key=a[2].join();
      if(key!==touch)focus(2);
      touch=key;
    }
    if(op==='state'){com=a[1];trail.push(com)}
    if(op==='point'){
      const i=open.foot||0;
      const value=a[3]?'1':'0';
      if(phase[i]!==value)focus(3);
      phase=phase.substring(0,i)+value+phase.substring(i+1);
      open.foot=i+1;
    }
    if(op==='solve'){
      const key=a[0][5].map(x=>Number(x<0)).join();
      if(key!==negative)focus(4);
      negative=key;
    }
    if(op==='clip'){
      const key=a[0].map((x,i)=>Number(Math.abs(x)>=init.limit[i])).join();
      if(key!==clipped)focus(5);
      clipped=key;
    }
    if(op==='force'){
      if(force!==a[0]){
        if(a[0])pushes.push(count);
        focus(8);
      }
      force=a[0];
    }
    if(op==='advance'){
      body=open.after=row.pop();time=a[0];steps++;focus(1);
    }
    open.rows.push(row);count++;
    if(op==='test')commit();
  }
  add(['params',init.params,init.decoder,'walk.py']);
  add(['load',[init.mass,init.height,init.lower],init.calls,'run.py']);
  commit();
  function append(packet){
    for(const row of packet.rows){
      if(row[0]==='end'&&!open){
        open=cycles.at(-1);open.rows=JSON.parse(open.saved);cached=null;
      }
      add(row);
    }
    done=packet.last;
    if(done)commit();
    if(steps!==packet.steps)throw Error('Physics counter drift');
  }
  function at(index){
    if(index<0||index>=count)throw Error('Missing visit');
    let lo=0,hi=cycles.length;
    while(lo+1<hi){
      const m=(lo+hi)>>1;
      if(cycles[m].at<=index)lo=m;
      else hi=m;
    }
    const cycle=cycles[lo];
    const all=cycle.rows||(cached?.cycle===cycle?cached.rows:
      (cached={cycle,rows:JSON.parse(cycle.saved)}).rows);
    const rows=all.slice(0,index-cycle.at+1);
    const last=rows.at(-1),op=last[0],groups={},feet=[],fits=[];
    let path=cycle.tick;
    for(const e of rows){
      const [code,a]=e;
      groups[code]=a;
      if(code==='point')feet.push(a);
      if(code==='solve')fits.push(a);
      if(code==='state')path++;
    }
    const advanced=!!groups.advance;
    return {
      index,cycle:lo,first:cycle.at,rows,last,op,groups,feet,fits,
      done:index===count-1&&done,
      steps:cycle.tick+Number(advanced),path,
      body:advanced?cycle.after:cycle.body,time:groups.advance?.[0]??cycle.time,
      com:groups.state?.[1]||cycle.com,contact:groups.sample?.[1]||cycle.contact,
      force:groups.force?.[0]??cycle.force,forceFresh:!!groups.force,
      sample:groups.sample?.[0]??(lo?Math.max(0,cycle.time-init.dt):0)
    };
  }
  function findNext(current,mode,n){
    if(current.index>=count-1)return -1;
    let from=current.index+1;
    if(mode==='push')return pushes.find(x=>x>=from)??count-1;
    if(mode==='end')return count-1;
    if(mode==='single')return from;
    const i=Math.min(current.cycle+n,cycles.length-1),c=cycles[i];
    if(done&&i===cycles.length-1)return count-1;
    return Math.max(from,c.focus>=0?c.focus:(cycles[i+1]?.at??count)-1);
  }
  return {
    at,append,trail,findNext,
    get size(){return count},
    get finished(){return done},
    get push(){return pushes[0]},
    get latest(){return done?count-1:Math.max(0,cycles.at(-1).focus)},
    get ticks(){return steps}
  };
}
