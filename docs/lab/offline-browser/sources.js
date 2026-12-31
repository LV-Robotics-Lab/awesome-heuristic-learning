// This commit has no published reuse licence. Fetch only the reviewed files
// on a specific visit. A directory picker can supply the same bytes offline.

export const repo='sunheyi6/heuristic-computer-use';
export const commit='f51784d879813d2e33755322537330d651271a16';
export const root='records/browser/';
export const link=path=>'https://github.com/'+repo+'/blob/'+commit+'/'+root+path;
export const variants={frozen:'evidence/policy.py','03':'evidence/03/policy.py','02':'evidence/02/policy.py'};
export const planPath='evidence/holdout/plan.json';
export const pins={
  'workbench.html':'dc78adde8b382b3ab8e23ec5d87ce43dbaee59017fb801a2fb229be05cb42e73',
  'browser.py':'3ab677c09095cce87c8887f62d8ead3f9b002cc9595d85a017fa535cf60d769a',
  'cases.py':'3112f1e71730c2aebbfe4564aa7c28237cb11479da83a5add9fcd1367356aa86',
  'policy_worker.py':'2ce87535b0aa2a8cf1af6dc846859d1bbe32767be0ac7e5bdd0aa911ab7fb4b2',
  'evidence/02/policy.py':'cc2bf56698704de67e7635ce882b4cc0e1a31807c5992646c40bd93f4766eeef',
  'evidence/03/policy.py':'c6503d117991402d863b4cf6812b5c9665c4ca673f3a54656a43ef999f80a2ae',
  'evidence/policy.py':'952fd229df59f6d4f20dd7c43e8a6c892b6f6fe55fa17b002e99a3c66fd37ce3',
  [planPath]:'544ed214be919048ee77a1ac32933d8c9463cd16a3558702c01d52c2e17c0f20'
};

export async function sources(signal,folder){
  const {original,verified}=await import('../upstream.js');
  const pick=folder&&Array.from(folder);
  const utf8=new TextDecoder('utf-8',{fatal:true});
  const get=async([name,digest])=>{
    const path=root+name;
    let bytes;
    if(pick){
      const matches=pick.filter(f=>f.webkitRelativePath.endsWith('/'+path)||f.webkitRelativePath===path||f.webkitRelativePath==='browser/'+name);
      if(matches.length!==1||matches[0].size>16384)throw Error(path);
      bytes=await verified(await matches[0].arrayBuffer(),digest);
    }else{
      try{
        bytes=await original({repo,sha:commit,path,file:'offline-browser/'+name,digest,signal,timeout:14500});
      }catch(e){throw Error(path+' · '+e.message)}
    }
    return [name,utf8.decode(bytes)];
  };
  const all=Object.fromEntries(await Promise.all(Object.entries(pins).map(get)));
  signal.throwIfAborted();
  return all;
}
