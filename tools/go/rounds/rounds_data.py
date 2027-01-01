"""Read the upstream Go lineage and check the identity of every artifact we use."""
import csv
import gzip
import hashlib
import io
import lzma
from pathlib import Path

REV = 'fec97ae6f94a085f1cb5a778f6124891bc632cba'
PINS = {
    '6.2/lineage.csv': '6ef8a4ec3d35c04554afef596659d9e21206e4364dc5a033189a14bf903d3f17',
    '6.3/lineage.csv': '0adbe3ed18ab9f65ec3732f90bc1ac53565eee77fe377a38bbde3b1e0b359509',
    '6.2/development.csv.gz': 'e4cbe925e7f44570dd1ced61a8d9e63d7c212c2dc07785e814112eba50f33a09',
    '6.3/development.csv.gz': 'c311953ab7d6bd2018130fd713db4958b81af4f4f34d76c419c97c09204ab687',
    '6.3/endpoint.csv.gz': 'b78a017da06585bde74d9692df314bfcb22dff73c6ceedc0d592cf7ef1eba84a',
    'main.cc': 'c3b4907b604d0f4b33c9782f4df748fb41f29484a139b37f308c27e5955fb129',
    'board.h': '1bcdb81738102f4b15ec5cb42c597f22e78003364fb07800d44dacc39b9bde0f',
    'api.h': '05515ef8fa9646a642095123498b02d7226f012b07de6586a2caffadb94d069f',
}
SIDES = ('6.3', '6.2')
RIVALS = ('pachi', 'gnu', 'kata')
SOURCE = Path(__file__).resolve().parent
WEB = SOURCE.parents[2] / 'docs/lab/go63/rounds'
SEED = 789692860
PRESETS = (0, 8, 42)
EXAMPLES = ('63-008','63-009','62-001','62-002','63-000','62-000','62-127','63-227',
            '62-011','62-021','62-037','62-129','63-081','62-092','62-111')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def checked(base, path, expected=None):
    data = (base / path).read_bytes()
    if digest(data) != (expected or PINS[path]):
        raise ValueError(f'Unexpected file {path}')
    return data


def records(base, path):
    data = checked(base, path)
    if path.endswith('.gz'):
        data = gzip.decompress(data)
    return csv.DictReader(io.StringIO(data.decode()))


def key(v, r):
    return f'{v.replace(".", "")}-{int(r):03d}'


def lineage(base):
    rows = {}
    for v in SIDES:
        earliest = {}
        sources = {}
        tables = {}
        for i,r in enumerate(records(base, v+'/lineage.csv')):
            n = int(r['round'])
            h, w = r['source_sha256'], r['weights_sha256']
            if n != i or earliest.setdefault((h,w), n) != int(r['first_seen']):
                raise ValueError(f'Inconsistent lineage {v} {i}')
            src = sources.setdefault(h, n)
            name = key(v, n)
            rows[name] = dict(r, series=v, number=n, first=earliest[h,w],
                              module=key(v, src), table=tables.setdefault(w,n) if w else None)
        if i != 300:
            raise ValueError(v)
    return rows


def opening(base):
    row = next(records(base, '6.3/endpoint.csv.gz'))
    if row['rival']!='pachi' or int(row['seed'])!=SEED or row['side']!='B':
        raise ValueError('Opening mismatch')
    return list(map(int, row['moves'].split()))[:max(PRESETS)]


def unique(rows, only=None):
    """Compile each source once. A single source may be evaluated with several weight files."""
    result = {}
    for name in dict.fromkeys([*EXAMPLES,*rows] if not only else only):
        r = rows[name]
        if not only and r['number'] != r['first']:
            continue
        result.setdefault(r['module'], []).append(name)
    return result


def isolate(base, tmp, r):
    for p in ('main.cc','board.h','api.h'):
        (tmp/p).write_bytes(checked(base,p))
    src = checked(base, r['series']+'/'+r['source'], r['source_sha256'])
    (tmp/'solution.h').write_bytes(src)
    return src.decode()


def weights(base, cache, r):
    if not r['weights']:
        return None
    sha = r['weights_sha256']
    path = cache / (sha+'.bin')
    if path.exists():
        checked(cache,path.name,sha)
    else:
        f = base / r['series'] / r['weights']
        data = f.read_bytes()
        if data.startswith(b'version https://git-lfs'):
            raise ValueError('Fetch Git LFS file '+str(f))
        if f.suffix=='.xz':
            data = lzma.decompress(data)
        if digest(data)!=sha:
            raise ValueError(f)
        cache.mkdir(exist_ok=True,parents=True)
        path.write_bytes(data)
    return path.resolve()
