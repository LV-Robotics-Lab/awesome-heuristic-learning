// A packed, untouched MJB. Geometry compression never changes collision data.
import {verified} from '../../upstream.js';
import {decode} from './compact.js';

export async function payload(url,meta,signal) {
  url.searchParams.set('v',meta.model.slice(0,12));
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('MuJoCo model HTTP '+response.status);
  const packed=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  signal?.throwIfAborted();
  return verified(decode(packed,meta),meta.model);
}
