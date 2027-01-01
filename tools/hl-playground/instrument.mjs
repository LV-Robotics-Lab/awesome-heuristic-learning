// This deliberately narrow transformer only receives the byte-checked snapshot.
// Yield from the executed statement itself. There is no separate animation program.
import assert from 'node:assert/strict';
const math=(s,n)=>s.replace(/\bMath\.(\w+)\(/g,(_,fn)=>'T.math('+n+',"'+fn+'",');
function item(n,action,args,end=n,fn='step'){
  return `yield T.item(${n},"${action}",{${args}},"${fn}",${end});`;
}
function emit(line,n,end){
  let src=math(line.trim(),n);
  if(src==='break;')return item(n,'break','')+src;
  if(src.startsWith('return ')){
    const expr=src.replace(/^return |;$/g,'');
    return 'const result='+expr+';'+item(n,'return','result')+'return result;';
  }
  if(src.startsWith('trail.'))return src+item(n,'write','length:trail.length');
  if(src==='let near, b, d;')return src+item(n,'write','near,b,d');
  let args;
  const dec=/^(?:const|let) (\w+)\s*=/.exec(src);
  if(dec){
    args=[dec[1],...Array.from(src.matchAll(/,\s*(\w+)\s*=(?!=)/g),m=>m[1])].join(',');
  }else{
    const lhs=/^(\w+(?:\.\w+)?)\s*\+?=/.exec(src);
    assert(lhs,'Unhandled statement '+src);
    args=lhs[1].includes('.')?'"'+lhs[1]+'":'+lhs[1]:lhs[1];
  }
  // Calls of Once.limit have no further enclosing expression in this snapshot.
  if(/\blimit\(/.test(src)){
    assert(/=\s*limit\(.*\);$/.test(src));
    src=src.replace('limit(',`yield* limit(${n},`);
  }
  if(['near','b','d'].includes(args)&&src.endsWith('= p;'))args+=':{...p}';
  return src+item(n,'write',args,end);
}
export function policy(key,code){
  const out=[`export function create${key}(T){`],rows=code.trimEnd().split(/\r?\n/);
  let body=false;
  for(let i=0;i<rows.length;i++){
    const n=i+1,raw=rows[i],space='  '+raw.slice(0,raw.length-raw.trimStart().length);
    let text=raw.trim();
    if(!text||text.startsWith('//'))continue;
    if(text.startsWith('function step(')){
      body=true;
      out.push('  '+text.replace('function step','function* step'));
      out.push('    '+item(n,'entry','...arguments[0],dt'));
    }else if(!body){
      if(key==='Once'&&n===1){
        const expr=math(text.split('=>')[1].trim(),1);
        out.push('  const limit=function*(caller,x,lo,hi){',
          '    '+item(1,'entry','caller,x,lo,hi',1,'limit'),
          '    const result='+expr+item(1,'return','caller,result',1,'limit'),
          '    return result;','  };');
      }else out.push('  '+text);
    }else if(text.startsWith('for ')){
      assert.equal(text,'for (const p of trail) {');
      out.push(space+item(n,'loop','length:trail.length'),space+text,space+'  '+item(n,'iteration','p:{...p}'));
    }else if(/^(else )?if\s*\(/.test(text)){
      const start=text.indexOf('(');
      let j=start,count=1;
      while(count&&++j<text.length){
        if(text[j]==='(')count++;
        if(text[j]===')')count--;
      }
      assert.equal(count,0);
      const expression=math(text.slice(start+1,j),n),tail=text.slice(j+1).trim();
      out.push(space+text.slice(0,start)+`(yield* T.test(${n},${expression})){`);
      if(tail!=='{')out.push(space+'  '+emit(tail,n,n),space+'}');
    }else if(text==='}'){
      out.push(space+'}');
    }else{
      while(!text.endsWith(';')){
        assert(++i<rows.length,'Unterminated '+text);
        text+=' '+rows[i].trim();
      }
      out.push(space+emit(text,n,i+1));
    }
  }
  assert(body);
  out.push('  return step;','}');
  return out.join('\n');
}

export function engine(code){
  let text=code.trimEnd().replaceAll('\r','');
  function swap(before,after){
    assert.equal(text.split(before).length,2,before);
    text=text.replace(before,after);
  }
  // Keep the selected segment and its closest point for the two projection views.
  swap('let best=Infinity','let segment,px,py,best=Infinity');
  swap('best=d2;','best=d2; segment=i;px=a.x+p*dx;py=a.y+p*dy;');
  swap('{e,s,heading,behind,finish}','{e,s,heading,behind,finish,segment,px,py}');
  swap('export function race(sc,policy,record=false)','export function* race(sc,policy,record,T)');
  swap('const {centerline:line,totalLength:L,halfWidth:h}=sc.trackGeometry;',
    'const Math=T.numeric;\n  const {centerline:line,totalLength:L,halfWidth:h}=sc.trackGeometry;');
  swap('const sensor=project(line,x+cfg.arm*Math.cos(yaw),y+cfg.arm*Math.sin(yaw)).e;',
  `yield T.axle(i,t,x,y,yaw,left,right,at);
    const sx=x+cfg.arm*Math.cos(yaw),sy=y+cfg.arm*Math.sin(yaw);
    const projection=project(line,sx,sy),sensor=projection.e;
    yield T.probe(sx,sy,projection);`);
  swap('lastS=at.s;',`yield T.engine(35,'bounds',{e,h,ds:at.s-lastS,reason,peak,rms:Math.sqrt(sq/(i+1))},'race',37);
    lastS=at.s;`);
  swap('const start=performance.now();',`yield T.engine(40,'input',obs);
      const start=performance.now();`);
  // evaluate.mjs uses a fresh function and a JSON round-trip at the VM boundary.
  swap("try{pair=policy(obs,cfg.dt);if(!admissible(pair))reason='invalid'}catch{reason='invalid'}",
    `try{
        pair=JSON.parse(JSON.stringify(yield* policy(obs,cfg.dt)));
        const ok=admissible(pair);
        yield T.engine(42,'valid',{pair,ok},'admissible');
        if(!ok)reason='invalid';
      }catch{reason='invalid'}`);
  swap('const l=drive(left,a),r=drive(right,b);',
    `const l=drive(left,a);
    yield T.engine(58,'motorL',{left,a,l},'drive');
    const r=drive(right,b);
    yield T.engine(58,'motorR',{right,b,r},'drive');`);
  swap('x+=(dl+dr)/2',`yield T.engine(59,'integrate',{dl,dr,turn});
    x+=(dl+dr)/2`);
  swap('yaw+=turn;left=l;right=r;',
    `yaw+=turn;left=l;right=r;
    yield T.engine(60,'motion',{x,y,yaw,left,right},'race',61);`);
  return text;
}
