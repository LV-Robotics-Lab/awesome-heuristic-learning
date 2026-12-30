// Independent browser baseline. The isolated test worker imports the pinned
// upstream file directly, with no AST instrumentation or gallery controller.
export async function plain(origin){
  const {runtime}=await import(origin+'/lab/jepa2265/source.js');
  const {verified}=await import(origin+'/lab/upstream.js');
  const {digests}=await import(origin+'/lab/kws/manifest.js');
  const py=await runtime();
  py.FS.mkdir('/reference');
  for(const name of ['kws.py','model.npz']){
    const data=await (await fetch(origin+'/lab/kws/'+name)).arrayBuffer();
    py.FS.writeFile('/reference/'+name,new Uint8Array(await verified(data,digests[name])));
  }
  const score=py.runPython([
    "import numpy as np, sys",
    "sys.path.insert(0, '/reference')",
    "import kws",
    "original = kws.KeywordSpotter()",
    "def inference(values):",
    "    x = kws.fit_length(np.frombuffer(values.to_py(), '<i2').copy())",
    "    s, heard, aligned, flat = original.explain(x)",
    "    return [np.ascontiguousarray(a,'<f4').tobytes() for a in (s, heard, aligned, flat)]",
    "inference"
  ].join('\n'));
  self.onmessage=({data})=>{
    const proxy=score(data);
    try{
      const list=proxy.toJs().map(v=>new Float32Array(v.slice().buffer));
      postMessage(list,list.map(x=>x.buffer));
    }finally{proxy.destroy()}
  };
  postMessage('ready');
}
