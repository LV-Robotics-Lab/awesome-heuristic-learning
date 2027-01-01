// Verification only. These two pinned CLI scripts normally write into the checkout.
// Route their outputs to memory and retain the rows before each aggregate.
export function instrumentAudit(path,code,quick=false){
  const lines=code.split('\n');
  const swap=(n,t)=>{lines[n-1]=t};
  if(path==='tests/verify-circuit.mjs'){
    swap(3,'');
    if(typeof process==='undefined')swap(4,'const assert=globalThis.q4Check.assert;');
    swap(14,'const quick='+JSON.stringify(quick));
    lines[48]+='\n  globalThis.q4Check.flight(!!plant,row,metrics,data,STRIDE,CH)';
    // Keep every assertion. No filesystem operation is evaluated.
    return lines.slice(0,163).join('\n')+'\nexport {results}';
  }
  if(path==='scripts/tune-circuit.mjs'){
    lines.forEach((line,i)=>{
      if(line.includes("from 'node:fs'"))swap(i+1,'');
      if(typeof process==='undefined'&&line.includes("from 'node:assert/strict'"))swap(i+1,'const assert=globalThis.q4Check.assert;');
    });
    return lines.slice(0,61).join('\n')+'\nexport {report}';
  }
  return code;
}
export function recorder(save){
  const rows={internal:[],reference:[]},samples={};
  const check=(v,msg)=>{if(!v)throw Error(msg||'Author assertion failed')};
  globalThis.q4Check={
    assert:{ok:check,fail:s=>check(false,s),equal:(l,r)=>check(Object.is(l,r)),deepEqual:(l,r)=>check(JSON.stringify(l)===JSON.stringify(r))},
    flight(plant,row,measure,data,stride,channels){
      const type=plant?'reference':'internal';
      if(!rows[type].length&&save)save(type,data,stride,channels);
      if(row.seed===undefined&&rows[type].length)return; // alternate timesteps
      rows[type].push({...row,...measure});
      const key=type+'-'+(row.seed??'default');
      const values=[];
      for(let time=0;time<=24000;time+=1000)
        values.push(Array.from(data.subarray(time*stride,(time+1)*stride)));
      samples[key]=values;
    }
  };
  return {rows,samples};
}
