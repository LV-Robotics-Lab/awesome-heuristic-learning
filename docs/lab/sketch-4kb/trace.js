// Source positions are byte offsets in two pinned, ASCII files. A row is a
// contiguous span, not a claim about a line number in the minified source.
export const spans=[
  [3330,3389],[3518,3653],[3653,3705],[3705,3801],[3802,3858],
  [3859,3960],[3961,4055],[4057,4066],[448,635],[1059,1148],[1149,1160]
];

// This generator is compiled only inside the disposable, classic worker.
// All scratch names used by the compact source are local to one request.
// Its unmodified counterpart runs in a separate scope as an output check.
function* observe($request){
  let W,P,i,x,r,U,N,v,a,m,b,G,g,p,w,D,X,Y,Z,E,e,n,H,Q,f,q,A,B,C,V,I,y,K,J;
  let $calls={},$numbers=0,$points=0,$builders=0,$strokes=0,$first=0,$place=false;
  let $round=0,$figure=0,$eligible=0,$tries=0,$best=null,$spread=0,$shown=[],$given=[];
  let $scores=[],$accepted=[],$choices=0;
  const $hand=$request.hand,$owner=$hand?'finish › ask › F':'F';
  function $call(path,times=1){if(times)$calls[path]=($calls[path]||0)+times}
  function $event(pos,kind,owner,delay=128,extra={}){
    const calls=Object.entries($calls).map(([path,n])=>({path,n}));
    $calls={};
    return {pos,kind,owner,delay,calls,decoded:$first,strokes:$strokes,round:$round,figure:$figure,
      eligible:$eligible,tries:$tries,best:$best,ink:$given,guess:$shown,accepted:$accepted,
      scores:$scores.slice(),...extra};
  }
  function $copy(lines){return lines.map(s=>s.map(([x,y])=>[x,y]))}
  function $newInput(s){
    $round++;$best=null;$scores=[];$figure=$eligible=$tries=$choices=0;
    $given=$copy(s);$shown=[];
  }
  function $unpacked(){
    const part=G.slice($first);
    $first=G.length;
    $call('decode › N',$numbers);$numbers=0;
    return $event(1,'unpack','decode',135,{part,consumed:i});
  }
  function $scan(){
    $tries++;
    $call($owner+' › p',$points);$points=0;
  }
  function $record(){
    const score=C>0?C*C*V:0;
    $scores[$figure-1]=Math.max($scores[$figure-1]||0,score/$spread);
    return {id:$figure,mirror:q,done:f,scale:C,score,fit:score/$spread};
  }
  function $mapCalls(){
    // Count I(k) once per curve and its returned closure once per point.
    const where=$owner+($place?'':' › flatMap');
    $call(where+' › I',$builders);
    $call(where+' › I(k)',$points);
    $call(where+' › I(k) › p',$points);
    $points=$builders=0;
  }
  function $answer(output){
    const untouched=$hand?finish($copy($request.s)):F($copy($request.s));
    if(!Array.isArray(output)||output.some(s=>!s.length||s.some(point=>point.length!==2||!point.every(Number.isFinite))))
      throw Error('Non-finite stroke');
    if(JSON.stringify(output)!==JSON.stringify(untouched))throw Error('Observed output differs from the original');
    return $event($hand?11:8,'result',$hand?'finish':'F',160,{last:true,result:output,verified:true});
  }
  __SOURCE_PLACEHOLDER__();
}

function service(){
  let execute;
  self.onmessage=({data})=>{
    try{
      if(data.input){
        const {s,hand}=data.input;
        if(!Array.isArray(s)||!s.length||s.length>32||typeof hand!=='boolean')throw Error('Invalid drawing');
        let count=0;
        for(const line of s){
          if(!Array.isArray(line)||!line.length||(count+=line.length)>1536)throw Error('Drawing too long');
          for(const point of line)if(!Array.isArray(point)||point.length!==2||
            !point.every(x=>Number.isFinite(x)&&Math.abs(x)<65536))throw Error('Invalid point');
        }
        execute=observe({s,hand});
      }
      const events=[];
      for(let j=0;j<Math.max(1,Math.min(256,data.count||1));j++){
        const {value,done}=execute.next();
        if(!value||done!==!!value.last)throw Error('Unexpected stop');
        if(!data.terminal||done)events.push(value);
        if(done){execute=null;break}
      }
      self.postMessage({events});
    }catch(error){
      execute=null;self.postMessage({problem:String(error.message||error).slice(0,200)});
    }
  };
  self.postMessage({ready:true});
}

// Preserve the original expressions, including the bitwise test, floating
// decrement, callback order and endpoint correction. The additions count
// calls and suspend between statements. Never concatenate user input.
export function workerBody(compact,helper){
  if(compact.length!==4066||helper.length!==1161)throw Error('Unexpected source size');
  const p=(a,b)=>compact.slice(a,b),h=(a,b)=>helper.slice(a,b);
  const observed=[
    p(0,3166),'$numbers++;',p(3166,3356),'{',p(3356,3389),
    '$strokes+=g.length;if([1,16,48,80,97].includes(G.length))yield $unpacked();}',
    p(3389,3399),'$points++,',p(3399,3484),
    'function* $F(S){$call($owner);$newInput(S);',p(3490,3653),
    '$spread=E.reduce((z,item)=>z+(item[3]-X/n)**2+(item[4]-Y/n)**2,1e-9);',
    "yield $event(2,'input',$owner,180,{points:n,pen:[H,Q]});",
    p(3653,3664),'{if(g.length)$figure++;if(g[e])$eligible++;',
    p(3664,3705),'{',p(3705,3801),';$scan();',
    "if($tries===1&&$round===1)yield $event(4,'probe',$owner,190,{count:n,mirror:q,variance:V});",
    p(3802,3836),';const $trial=$record();if(',p(3837,3848),'){',p(3851,3858),';',
    '$choices++;$best=$trial;$shown=[];',
    "if($round===1)yield $event(5,'score',$owner,110);",
    '$place=true;',p(3859,3864),'($builders++,',p(3864,3934),')',p(3934,3960),';$mapCalls();$place=false;',
    "if($round===1&&$choices<=3)yield $event(6,'align',$owner,145,{dx:K,dy:J});",
    "$call($owner+' › flatMap');",p(3961,4055),';$mapCalls();$shown=Z;',
    "if($round===1)yield $event(7,'candidate',$owner,195);",
    '}}',
    "if(g.length&&($figure===97||($round===1&&$figure%10===0)))yield $event(3,'scan',$owner,118);",
    '}',p(4057),
    // For interactive drawings, observe the author's separate clean-and-refit loop.
    h(83,102),"$call('finish › ask › clean › thin');",h(102,467),"$call('finish › ask › clean');",h(467,691),
    "function* $ask(ink){$call('finish › ask');",
    'const $prepared=',h(719,729),';',
    "yield $event(9,'clean','finish › ask',115,{prepared:$prepared});",
    h(709,717),'(yield* $F($prepared))',h(730,866),
    "function* $finish(ink){$call('finish');",h(887,990),'yield* $',h(990,1148),
    ';$accepted=out.slice();$shown=[];',
    "yield $event(10,'append','finish',210);",h(1148),
    'const $out=$hand?yield* $finish($copy($request.s)):yield* $F($copy($request.s));',
    'return $answer($out);'
  ].join('');
  const fn=observe.toString().replace('__SOURCE_PLACEHOLDER__();',()=>observed);
  if(fn.includes('__SOURCE_PLACEHOLDER__'))throw Error('Cannot install source observers');
  // The checked code is numeric only. Suppress network and import APIs on
  // the inner worker as an extra guard. Digest checks are mandatory.
  const withoutNetwork='for(const key of ["fetch","XMLHttpRequest","WebSocket","EventSource","importScripts","Worker","SharedWorker","BroadcastChannel"])Object.defineProperty(self,key,{value:undefined});';
  return [withoutNetwork,compact,';',helper,';',fn,';(',service.toString(),')();'].join('\n');
}
