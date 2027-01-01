// Reuse the SO-101 mesh archive already in the gallery.
import {decode} from '../../docs/lab/vendor/mj315/compact.js';
import {readFileSync as read,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
const file=name=>read(new URL('../../docs/lab/novak101/'+name,import.meta.url));
const m=JSON.parse(file('models.json')).v2.compact;
const model=decode(gunzipSync(file('robot.bin')),m);
if(createHash('sha256').update(model).digest('hex')!==m.model)throw Error('Wrong SO-101 asset');
writeFileSync(process.argv[2],model);
