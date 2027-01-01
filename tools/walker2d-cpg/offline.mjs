// Serve verified upstream files to this isolated Playwright context only.
// Keep the separate, unlicensed checkout outside the published site.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const {source}=JSON.parse(readFileSync(new URL('./files.json',import.meta.url),'utf8'));
export async function local(context,url){
  const root=new URL(url),prefix=new URL('media/sources/walker2d-cpg/',root);
  assert.ok(['127.0.0.1','localhost','[::1]'].includes(root.hostname));
  const dir=process.env.WALKER_CHECKOUT;
  await context.route('**/*',route=>{
    const path=new URL(route.request().url());
    if(path.origin!==root.origin)return route.abort();
    if(dir&&path.pathname.startsWith(prefix.pathname)){
      const file=decodeURIComponent(path.pathname.slice(prefix.pathname.length));
      assert.ok(file.startsWith('hl_walker/')&&Object.hasOwn(source,file));
      const body=readFileSync(resolve(dir,file));
      assert.equal(createHash('sha256').update(body).digest('hex'),source[file]);
      return route.fulfill({status:200,body,contentType:'application/octet-stream'});
    }
    return route.continue();
  });
}
