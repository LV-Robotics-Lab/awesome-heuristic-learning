"""Join per-problem results. Run inside the build directory after both binaries."""
import base64
import csv
import hashlib
import json
from pathlib import Path

import numpy as np


def sha(data):
    return hashlib.sha256(data).hexdigest()


def outputs():
    host = list(csv.DictReader(Path('native.csv').open()))
    plain = json.loads(Path('plain-chrome.json').read_text())
    traced = json.loads(Path('traced-chrome.json').read_text())
    assert len(host) == len(plain) == len(traced) == 1801
    for native, wasm, observed in zip(host, plain, traced, strict=True):
        key = native['id']
        assert key == wasm['id'] == observed['id']
        assert int(native['allowed']) == wasm['allowed'] == observed['allowed'], key
        row = dict(id=key, eligible=wasm['allowed'])
        if not wasm['allowed']:
            yield row
            continue
        # The two in-browser binaries must agree even when the host differs.
        assert observed['count'] > 0 and wasm['count'] == 0
        for k in ('bin', 'used', 'result', 'samples', 'length', 'points', 'position', 'ends'):
            assert wasm[k] == observed[k], (key, k)
        host_path = Path('paths', key+'.bin').read_bytes()
        web_path = base64.b64decode(wasm['bin'], validate=True)
        assert native['sha256'] == sha(host_path)
        assert wasm['sha256'] == observed['sha256'] == sha(web_path)
        row['stops'] = observed['count']
        for variant, record in (('native', native), ('chrome', wasm)):
            assert int(record['points']) >= 0
            assert 0 <= int(record['used']) <= 1000000
            for k in ('result', 'points', 'used', 'samples'):
                row[variant+'_'+k] = int(record[k])
            row[variant+'_length'] = format(float(record['length']), '.11f')
            row[variant+'_sha256'] = record['sha256']
        row['identical'] = int(host_path == web_path)
        if key == 'rack':
            ref = np.fromfile('author.bin', '<f4')
            for build, content in (('native',host_path), ('chrome',web_path)):
                diff = np.max(np.abs(np.frombuffer(content, '<f4') - ref))
                row[build+'_demo_delta'] = format(float(diff), '.10g')
        yield row


def main():
    rows = list(outputs())
    shelf, cases = rows[0], rows[1:]
    with Path('results.csv').open('w') as f:
        writer = csv.DictWriter(f, fieldnames=shelf.keys(), lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    valid = ''.join(str(x['eligible']) for x in cases)
    Path('allowed.txt').write_text(valid)
    print('Eligible pairs', valid.count('1'), 'Total stops incl. demo', sum(x.get('stops',0) for x in rows))
    for kind in ('chrome','native'):
        solved = [x for x in cases if x.get(kind+'_result') == 1]
        print(kind, len(solved), 'mean length', np.mean([float(r[kind+'_length']) for r in solved]))
        print('Demo error', shelf[kind+'_demo_delta'])
    print('Different verdicts', [x['id'] for x in cases if x.get('native_result') != x.get('chrome_result')])
    print('No route in Chrome', [x['id'] for x in cases if x.get('chrome_result') == 0])


if __name__ == '__main__':
    main()
