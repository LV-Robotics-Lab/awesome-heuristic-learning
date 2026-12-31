import {boot} from '/lab/classic/gauges/runtime.js';
let context,check;
onmessage=async ({data})=>{
  try{
    if(data.init){
      context=await boot(()=>{},data.instrumented);
      const {py,origins}=context;
      py.runPython(await (await fetch('/check_episodes.py')).text());
      check=py.globals.get('check');
      postMessage({origins,versions:JSON.parse(py.runPython("json.dumps(VER)"))});return;
    }
    const replies=[];
    for(const row of data.rows){
      const r=await fetch('/fixtures/'+row.name+'-'+row.seed+'.bin');
      if(!r.ok)throw Error('Native fixture absent');
      context.py.FS.writeFile('/fixtures',new Uint8Array(await r.arrayBuffer()));
      replies.push(JSON.parse(check(JSON.stringify(row))));
    }
    postMessage({replies});
  }catch(e){postMessage({error:String(e.stack||e)})}
};
