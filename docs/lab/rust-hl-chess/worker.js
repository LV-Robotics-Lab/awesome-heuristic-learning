// Only a local board index, a depth and moves played here reach the engine.
const engine = (async () => {
  const response = await fetch(new URL('./engine.wasm?v=rhl1', import.meta.url));
  if (!response.ok) throw Error('engine.wasm · ' + response.status);
  const {instance} = await WebAssembly.instantiate(await response.arrayBuffer());
  return instance.exports;
})();
const encoder = new TextEncoder(), decoder = new TextDecoder();
onmessage = async ({data:{ticket, preset, depth, history}}) => {
  try {
    const e=await engine;
    if (!Array.isArray(history) || history.some(u=>!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(u))) throw Error('Move list');
    const moves=encoder.encode(history.join(' '));
    if(moves.length>8192)throw Error('Move limit');
    const ptr=e.input();
    new Uint8Array(e.memory.buffer,ptr,moves.length).set(moves);
    const len=e.run(preset,depth,moves.length);
    if(!len)throw Error('Illegal move or invalid position');
    const out=e.output();
    postMessage({ticket, report:JSON.parse(decoder.decode(new Uint8Array(e.memory.buffer,out,len)))});
  } catch(error) {
    postMessage({ticket,error:error.message});
  }
};
