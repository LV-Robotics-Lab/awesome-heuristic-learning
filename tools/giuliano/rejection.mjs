// Development controls from the author's pinned checks.py. This separate
// test has no entry point in the gallery or in the held-out comparisons.
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)('playwright');
const [base,src,output]=process.argv.slice(2),origin=new URL(base);
assert(['localhost','127.0.0.1'].includes(origin.hostname),'Use a local docs server');
const check=await fs.readFile(path.join(src,'checks.py'));
const hash=createHash('sha256').update(check).digest('hex');
assert.equal(hash,'70c20f456bad648aa214d0de50361fc0b2ef4d0b869140089d0e4e935de4e4b6');
const browser=await chromium.launch({channel:process.env.CHANNEL||'chrome',headless:true,
  args:['--num-raster-threads=1','--renderer-process-limit=1','--disable-background-networking']});
try{
  const page=await browser.newPage();
  await page.goto(new URL('lab/giuliano/manifest.js',origin).href);
  const results=await page.evaluate(async control=>{
    const {assets,text}=await import('./world.js'),{runtime}=await import('../jepa2265/source.js');
    const [models,py]=await Promise.all([assets(),runtime(['numpy','opencv-python'])]);
    for(const name of ['policy','trial','camera','world']){
      py.FS.writeFile('/'+name+'.py',await text(name+'.py.txt'));
    }
    py.runPython(await text('bridge.py'));
    py.FS.writeFile('/checks.py',control);
    // Run the original idle and stale function bodies with precisely the
    // dependency they capture in check(). Retain the real Python judge.
    py.runPython([
      'original = policy.play',
      "source_tree = ast.parse(Path('/checks.py').read_bytes())",
      "for fn in ast.walk(source_tree):",
      "    if isinstance(fn, ast.FunctionDef) and fn.name in ('idle','stale'):",
      "        exec(compile(ast.Module(body=[fn], type_ignores=[]), '/checks.py', 'exec'))",
      'def select(test):',
      "    policy.play = {'active':original,'idle':idle,'stale':stale}[test]"
    ].join('\n'));
    const select=py.globals.get('select'),reset=py.globals.get('reset'),resume=py.globals.get('resume');
    const rows=[];
    async function run(task,seed,mode){
      // The two sides of the earbud use distinct meshes. Supply the same
      // template that the original setup will independently select.
      const side=task==='pod'?py.runPython('int(np.random.default_rng(82).choice([-1,1]))'):1;
      let world;
      for(let i=0;i<500;i++){
        world=await models({task,shift:1,layout:i});
        if(world.spec.side===side)break;
      }
      world.begin();
      select(mode);
      reset(world.api,JSON.stringify(world.spec),task,true,String(seed));
      for(let i=0;i<12000;i++){
        const batch=JSON.parse(resume());
        for(const [kind,,r] of batch){
          if(kind!=='result')continue;
          if(r.seed!==String(seed)||r.task!==task)throw Error('Wrong development trial');
          const row={task,seed,mode,ticks:r.ticks,frames:r.observations.length,
            passed:r.passed,failures:r.failures};
          rows.push(row);
          if(mode==='idle'&&(r.passed||!r.failures.some(x=>x.includes('pinch_lift'))))
            throw Error('Idle control accepted');
          if(mode==='stale'&&(r.passed||!r.failures.includes('regrasp')))
            throw Error('Failed to detect missing regrasp');
          if(mode==='active'&&!r.passed)throw Error('Active control failed');
          return;
        }
      }
      throw Error('No verdict');
    }
    for(const task of ['letters','cube','markers','pod','recovery']){
      await run(task,82,'idle');
      await run(task,82,'active');
    }
    await run('recovery',31,'active');
    await run('recovery',31,'stale');
    return rows;
  },check.toString('utf8'));
  const report={chrome:browser.version(),checks_sha256:hash,development:results};
  console.log(JSON.stringify(report,null,2));
  if(output)await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
}finally{await browser.close()}
