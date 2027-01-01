import {readFileSync} from 'node:fs';
const [source,...targets]=process.argv.slice(2);
const {n,version,rows}=JSON.parse(readFileSync(source,'utf8'));
for(const name of targets){
  const obj=await WebAssembly.instantiate(readFileSync(name),{});
  const w=obj.instance.exports;
  w._initialize();
  function validate(inputs){
    const peak=[0,0,0,0,0];
    let same=0;
    for(const [pts,ref] of inputs){
      const m=pts.length;
      if(m>8192)throw Error('Hull too large');
      new Float32Array(w.memory.buffer,w.load(),2*m).set(pts.flat());
      const measured=new Float32Array(w.memory.buffer,w.run(m),5);
      if(measured.every((x,i)=>x===ref[i]))same++;
      for(let i=0;i<5;i++)peak[i]=Math.max(peak[i],Math.abs(measured[i]-ref[i]));
    }
    return {n:inputs.length,same,peak};
  }
  console.log(JSON.stringify({name:name.split('/').pop(),version,generated:validate(rows.slice(0,n)),trial:validate(rows.slice(n))}));
}
