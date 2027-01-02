// JavaScript port of the MIT cache experiment. See LICENSE.txt and the three
// byte-for-byte upstream source files here. Each get() sees only one integer.
class Arc {
  constructor(c){
    this.c=c;this.p=0;this.m=new Map();this.L=Array.from({length:4},()=>new Set());
    this.misses=0;this.next=0;
  }
  add(x,k,slot){
    this.L[k].add(x);this.m.set(x,{k,slot});
  }
  drop(k){
    const x=this.L[k].values().next().value;
    if(k<2){this.evicted=x;this.free=this.m.get(x).slot}
    this.m.delete(x);this.L[k].delete(x);
    return x;
  }
  replace(side){
    const n=this.L[0].size,k=n>0&&(n>this.p||(side===3&&n===this.p))?0:1;
    this.add(this.drop(k),k+2,-1);
  }
  get(x){
    this.evicted=-1;this.free=-1;
    const [a,,u,v]=this.L,c=this.c,record=this.m.get(x);
    if(record){
      const k=record.k;
      if(k===2){this.p=Math.min(c,this.p+Math.max(1,v.size/u.size));this.replace(k)}
      if(k===3){this.p=Math.max(0,this.p-Math.max(1,u.size/v.size));this.replace(k)}
      this.L[k].delete(x);
      this.add(x,1,k<2?record.slot:this.free);
    }else{
      if(a.size+u.size===c){
        if(a.size<c){this.drop(2);this.replace(-1)}else this.drop(0);
      }else if(this.m.size>=c){
        if(this.m.size===2*c)this.drop(3);
        this.replace(-1);
      }
      this.add(x,0,this.free===-1?this.next++:this.free);
    }
    const hit=!!record&&record.k<2;
    if(!hit)this.misses++;
    return {hit,evicted:this.evicted,slot:this.m.get(x).slot,misses:this.misses,target:this.p};
  }
}
// A linear minimum has the same lexicographic ordering as the C++ set of
// (score,id) pairs, including exact ties. Slot IDs are display metadata only.
function lowest(q){
  let key,score=Infinity;
  for(const [x,r] of q)if(r.rank<score||r.rank===score&&x<key){key=x;score=r.rank}
  return key;
}
export class Rule{
  constructor(c,blend){
    this.c=c;this.blend=blend;this.t=this.misses=0;
    this.short=this.repeat=0;this.q=new Map();this.ghosts=new Map();
  }
  *get(x){
    const {q,ghosts,c,blend}=this,t=++this.t;
    const owner='run › Rule.get';
    const event=(pos,value,...names)=>({pos,value,owner,calls:names.map(n=>({path:owner+' › '+n,n:1}))});
    let r=q.get(x),hit=!!r;
    if(!hit)r=ghosts.get(x);
    const before=r?.heat||0,seen=r?.last||0,slot=hit?r.slot:q.size<c?q.size:-1;
    yield {...event(2,'#'+x,...(hit?['q.get']:['q.get','ghosts.get'])),before,seen,slot};
    yield {...event(3,hit?'true':'false'),hit};
    if(r){
      if(hit){q.delete(x);yield event(4,'#'+x,'q.delete')}
      else {ghosts.delete(x);yield event(5,'#'+x,'ghosts.delete')}
    }else r={freq:0};
    r.slot=slot;
    if(!hit&&q.size===c){
      const y=lowest(q),old=q.get(y);q.delete(y);
      r.slot=old.slot;
      yield {...event(6,'#'+y,'lowest','q.get','q.delete'),evicted:y,slot:r.slot};
      ghosts.set(y,old);
      yield event(7,'#'+y,'ghosts.set');
      if(ghosts.size>c){
        const key=ghosts.keys().next().value;ghosts.delete(key);
        yield event(8,'#'+key,'ghosts.keys','ghosts.delete');
      }
    }
    const gap=t-seen,h=c*6;
    yield {...event(9,String(gap)),gap};
    if(blend){
      this.short+=(Number(!!seen&&gap<c*.10)-this.short)/c;
      this.repeat+=(Number(!!seen&&gap>=c*.10&&gap<c*3)-this.repeat)/c;
      yield {...event(10,(100*this.short).toFixed(2)+'% / '+(100*this.repeat).toFixed(2)+'%'),short:this.short,repeat:this.repeat};
      if(seen){
        r.freq=Math.min(8,r.freq+(gap>4?3:1));
        yield {...event(11,String(r.freq),'Math.min'),freq:r.freq};
      }
      if(gap>8*c){r.freq=Math.floor(r.freq/2);yield {...event(12,String(r.freq),'Math.floor'),freq:r.freq}}
    }
    const base=before*Math.exp(-gap/h),credit=seen&&gap<4?.22:1;
    r.heat=base+credit;
    yield {...event(blend?13:10,r.heat.toFixed(4),'Math.exp'),base,credit,heat:r.heat};
    let w=1;
    if(blend){
      w=Math.min(1,Math.max(0,(this.repeat-this.short*1.6-.16)*5));
      yield {...event(14,(100*w).toFixed(1)+'%','Math.max','Math.min'),w};
    }
    r.last=t;
    r.rank=t+(blend?c*((1-w)*r.freq*.5+w*6*Math.log(r.heat)):h*Math.log(r.heat));
    yield {...event(blend?15:11,r.rank.toFixed(2),'Math.log'),rank:r.rank};
    q.set(x,r);if(!hit)this.misses++;
    yield {...event(blend?16:12,'#'+x,'q.set'),cycleEnd:true,misses:this.misses};
  }
}
export function* run(reads,{slots,rule}){
  const arc=new Arc(slots),p=new Rule(slots,rule==='blend');
  let cycle=0;
  for(const x of reads){
    const a=arc.get(x);
    cycle++;
    yield {cycle,x,a,misses:p.misses,pos:1,value:'#'+x,owner:'run',calls:[{path:'run › Arc.get',n:1}]};
    for(const op of p.get(x)){
      op.cycle=cycle;op.last=!!op.cycleEnd&&cycle===reads.length;
      yield op;
    }
  }
}
