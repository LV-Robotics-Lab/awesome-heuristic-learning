// The optional local archive keeps each upstream file as inert text.
// Each caller verifies its source bytes or parameters before using them.
export async function referenceFile(url,opts) {
  if (['localhost','127.0.0.1','[::1]'].includes(globalThis.location?.hostname)) {
    const filename=url.split('/').at(-1);
    const local=new URL('../media/sources/'+filename+(filename.endsWith('.txt')?'':'.txt'),import.meta.url);
    const response=await fetch(local,opts);
    if (response.ok) return response;
  }
  return fetch(url,opts);
}
