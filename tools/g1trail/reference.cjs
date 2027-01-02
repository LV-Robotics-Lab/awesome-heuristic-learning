// Run one upstream roll-out. Emit the post-step force and scoring table on
// stdout, with no float text conversion. Only hashes of the poses are saved.
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
const [work, id] = process.argv.slice(2);
const file = suffix => path.join(work, id+suffix);
const moduleRef = new WebAssembly.Module(fs.readFileSync(path.join(work,"oracle.wasm")));
const imports={};
for (const {module,name} of WebAssembly.Module.imports(moduleRef)) {
  (imports[module] ??= {})[name] = name==="mjp_pluginCount" ? ()=>0 : ()=>{throw Error(name)};
}
const e = new WebAssembly.Instance(moduleRef,imports).exports;
e._initialize();
const m = fs.readFileSync(file(".mjb")), bytes = new Uint8Array(e.memory.buffer);
bytes.set(m, e.scene());
bytes.set(fs.readFileSync(file(".seed")),e.seed());
const result=e.run(m.length,id.startsWith("a") ? 60000 : 225000);
if(result===-250000)throw Error("model layout");
const count=Math.abs(result);
const qpos=Buffer.from(bytes.buffer,e.poses(),count*50*8);
const all=crypto.createHash("sha256");
const width=512*50*8;
for(let j=0;j<qpos.length;j+=width)
  all.update(crypto.createHash("sha256").update(qpos.subarray(j,j+width)).digest());
fs.writeFileSync(file(".hash"),JSON.stringify({
  count, warning:result<0,
  sha256:crypto.createHash("sha256").update(qpos).digest("hex"),
  chunks:all.digest("hex"),
}));
process.stdout.write(Buffer.from(e.memory.buffer,e.data(),count*64*8));
