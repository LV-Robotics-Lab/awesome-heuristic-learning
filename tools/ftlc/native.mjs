/** Optional independent native audit. Requires a local, separately obtained
 * source checkout. The temporary executable is removed even after failure. */
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {tmpdir,arch,platform} from 'node:os';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {readFileSync,writeFileSync,mkdtempSync,realpathSync,rmSync} from 'node:fs';
import assert from 'node:assert/strict';
import {variants} from '../../docs/lab/ftlc/source.js';
const args=process.argv.slice(2),arg=n=>args.includes(n)?args[args.indexOf(n)+1]:null;
const src=arg('--src'),idx=arg('--idx'),cc=process.env.CC||'clang';
assert.ok(src&&idx,'Pass --src PATH/outputs/TinyMNIST --idx PATH/idx');
function run(command,params,opts={}){
  const r=spawnSync(command,params,{timeout:300000,...opts});
  if(r.error)throw r.error;
  assert.equal(r.status,0,String(r.stderr));
  return r.stdout;
}
const sha=data=>createHash('sha256').update(data).digest('hex');
const dataset=(name,expected,offset)=>{
  const gz=readFileSync(join(idx,'t10k-'+name+'-ubyte.gz'));
  assert.equal(sha(gz),expected);return gunzipSync(gz).subarray(offset);
};
const images=dataset('images-idx3','8d422c7b0a1c1c79245a5bcf07fe86e33eeafee792b84584aec276f5a2dbc4e6',16);
const labels=dataset('labels-idx1','f7ae60f92e00ec6debd23a6088c31dbd2371eca3ffa0defaefb259924204aec6',8);
assert.equal(images.length,7840000);assert.equal(labels.length,10000);
let code='#include <stdio.h>\n#include <limits.h>\n_Static_assert(CHAR_BIT==8&&sizeof(int)==4,"int32");\n';
for(const id of ['stroke','jointspin']){
  const bytes=readFileSync(join(src,id,'classifier.c'));
  assert.equal(sha(bytes),variants[id].c);
  code+='#define f '+id+'\n'+bytes.toString('ascii')+'\n#undef f\n#undef F\n';
}
code+=`
int main(void){
  unsigned char gray[784];int wide[784];
  while(fread(gray,1,sizeof gray,stdin)==sizeof gray){
    for(int i=0;i<784;i++)wide[i]=gray[i];
    putchar(stroke(gray));putchar(jointspin(wide));
  }
  return ferror(stdin)||ferror(stdout);
}
`;
const compiler=String(run(cc,['--version'])).split('\n')[0];
const work=realpathSync(mkdtempSync(join(tmpdir(),'digit-check-'))),path=join(work,'check');
const flags=['-std=c23','-O3','-fno-fast-math'];
const out={compiler,flags,platform:platform(),arch:arch(),rows:[]};
try{
  run(cc,[...flags,'-x','c','-','-lm','-o',path],{input:code});
  const sandbox='(version 1)(allow default)(deny network*)(deny process-fork)(deny file-write*)'+
    '(deny file-read* (subpath "/Users")(subpath "/private")(subpath "/Volumes")(subpath "/tmp"))'+
    '(allow file-read* (literal (param "PROGRAM")))';
  const mac=platform()==='darwin';
  const guesses=run(mac?'/usr/bin/sandbox-exec':path,mac?['-D','PROGRAM='+path,'-p',sandbox,path]:[],
    {input:images,env:{PATH:'/usr/bin:/bin'}});
  assert.equal(guesses.length,20000);
  for(const [k,id]of ['stroke','jointspin'].entries()){
    const ref=readFileSync(join(src,'web',k?'jointspin.pred':'ftlc.pred'));
    assert.equal(sha(ref),k?'0f319e4eb2d119e538e9893a46aab4ae3a34cc5e882569235560aff5182a8ac0':
      '055ae478b7533618a96929d2b27695f76e9b1613c40c4b33be389668bd21ebfa');
    const y=Buffer.alloc(10000);
    let correct=0,changed=0;
    for(let i=0;i<y.length;i++){
      const v=y[i]=guesses[i*2+k];correct+=Number(v===labels[i]);changed+=Number(v!==ref[i]);
    }
    out.rows.push({id,correct,changed,sha256:sha(y)});
    console.log(id,correct,changed,sha(y));
    assert.equal(correct,k?9641:9912);assert.equal(changed,0);
  }
}finally{rmSync(work,{recursive:true,force:true})}
if(args.includes('--save'))writeFileSync(new URL('./native.json',import.meta.url),JSON.stringify(out,null,2)+'\n');
