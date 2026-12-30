// Zhenglin Cheng's play(), posted at https://x.com/cheng_zhenglin/status/2137841881212150237
// The post turns y.top into a URL. The linked Python text restores that token.
export const digest='f34274748530ef92f6d8e7abdb5f6574bacd31a051ed377b9242795296385972';
export async function getSource(signal){
  const response=await fetch(new URL('./play.py.txt',import.meta.url),{signal});
  if(!response.ok)throw Error('Could not load Cheng’s policy ('+response.status+')');
  const raw=await response.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',raw);
  const hex=Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
  if(raw.byteLength!==999||hex!==digest)throw Error('The 999-byte program did not match its published checksum.');
  return new TextDecoder().decode(raw);
}
