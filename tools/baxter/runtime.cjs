// Exercise the exact gallery worker driver, including its real call frames.
const {chromium}=require('playwright');
const fs=require('node:fs');
const base=process.argv[2]||'http://127.0.0.1:4292/';
const headings=fs.readFileSync('results.csv','utf8').trim().split('\n');
const keys=headings.shift().split(',');
const expected=Object.fromEntries(headings.map(s=>{
  const values=s.split(',');
  return [values[0],Object.fromEntries(keys.map((k,i)=>[k,values[i]]))];
}));
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--num-raster-threads=1']});
  try{
    const page=await browser.newPage();
    page.on('console',m=>console.log(m.text()));
    await page.goto(new URL('lab/baxter/model.json',base).href);
    const result=await page.evaluate(async({expected,all})=>{
      const {init,distances,eligible}=await import('./engine.js');
      const {lines,display}=await import('./guide.js');
      const t=(en,zh)=>en;
      const guide=new Map(lines(t).map(row=>[row[0],row]));
      const check=(ok,why)=>{if(!ok)throw new Error(why)};
      const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),
        x=>x.toString(16).padStart(2,'0')).join('');
      const reports=[];
      const examples={};
      const presets=['e0286','m0594','h0550','h0136'];
      const queries=Object.keys(expected).filter(id=>{
        check(+eligible(id)===+expected[id].eligible,id+' eligibility');
        return id!=='rack'&&eligible(id)&&(all||presets.includes(id));
      });
      for(const record of [false,true]){
        const {run,info}=await init(null,{record});
        const files={'baxter.cpp':info.planner,'travel.js':info.viewer,'audit.cpp':info.audit};
        check(info.live!==record,'Use a JSPI-capable browser to compare both paths');
        const seen=new Set(),offsets=[];
        let stops=0,played=0,passed=0,empty=0,count=0;
        for(const [layout,mm] of [...distances.map(n=>['rack',n]),...queries.map(id=>[id,0])]){
          const key=layout+':'+mm;
          const inspect=layout==='rack'||presets.includes(layout);
          const events=[];
          let root,output,n=0,complete=false,first=0,stamp=0,frame=-1;
          const ref=expected[layout];
          for await(const e of run({layout,mm})){
            const {pos,owner,state:s}=e;
            const r=guide.get(pos);
            check(r&&files[r[3]].split('\n')[pos-1]?.trim(),key+' line '+pos);
            check(s.pose.length===14&&s.pose.every(Number.isFinite)&&s.spheres.length===300,key+' pose');
            check(display(t,pos,s)&&owner&&!owner.includes('undefined'),key+' missing readout '+pos);
            if(e.calls?.length)check(e.calls[0].path===owner,key+' inconsistent stack');
            seen.add(pos);
            if(pos===352)root=s;
            check(root?.ends.length===28,key+' missing endpoints');
            if(pos===313&&!first)first=s.mark?1:-1;
            if(s.stamp){
              check(s.stamp===++stamp,key+' skipped hook');
              n++;
            }
            if(pos===379)output=s.p;
            if(inspect)events.push([pos,owner,s.mark,s.x,s.frame,s.contact?.fraction,...s.pose]);
            if(pos===22||pos===59||pos===50){
              const checksum=await digest(output);
              if(!mm){
                check(+ref.stops===n&&checksum===ref.chrome_sha256&&Number(ref.chrome_used)===s.used,key+' different path');
                check(+ref.chrome_result===(s.report?.result??0),key+' verdict');
              }
              if(pos===22)empty++;
              if(pos===59)passed++;
              check(pos!==50,key+' audit failed');
              if(layout==='rack')offsets.push({mm,direct:first===1,points:output.length/14,
                length:s.report.length,checks:s.report.checks,sha256:checksum});
              if(!inspect){complete=true;break}
            }
            if(s.play){
              played++;
              check(s.frame===++frame&&s.i>0&&s.i<output.length/14,key+' travel');
              if(e.last)check(s.pose.every((v,i)=>Math.abs(v-root.ends[14+i])<=1e-6),key+' missed goal');
            }
            if(e.last)complete=true;
          }
          check(complete,key+' truncated run');
          if(inspect){
            const h=await digest(new TextEncoder().encode(JSON.stringify(events)));
            if(record)check(examples[key]===h,key+' trace signatures');
            else examples[key]=h;
          }
          count++;stops+=n;
          if(!(count%250))console.log(record,count,stops);
        }
        check(offsets.length===29&&offsets.find(v=>v.direct)?.mm===625,'shifted rack');
        reports.push({live:info.live,count,passed,empty,stops,played,lines:[...seen].sort((a,b)=>a-b),offsets});
      }
      return {reports,examples};
    },{expected,all:process.argv.includes('--all')});
    fs.writeFileSync('runtime.json',JSON.stringify(result,null,2)+'\n');
    console.log(result.reports.map(({live,count,stops,passed,empty,played,lines})=>({live,count,stops,passed,empty,played,lines:lines.length})));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
