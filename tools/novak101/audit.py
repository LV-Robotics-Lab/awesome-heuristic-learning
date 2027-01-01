"""Check a complete native vs Chrome results file and (optionally) a second execution mode."""
import argparse
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[1] / 'docs' / 'lab' / 'novak101'
PAIRS = {'v1-v1': (40, 4), 'v1-v2': (40, 5), 'v2-v1': (0, 4), 'v2-v2': (40, 5)}


def parsed(file):
    return json.loads(file.read_text())


def audit(file, second):
    data = parsed(file)
    results = data['runs']
    assert len(results) == 180
    assert data['logged']['published'] == data['logged']['nativeMatches'] == 40
    reference = parsed(DOCS / 'reference.json')
    models = parsed(DOCS / 'models.json')
    for name, digest in re.findall(r"'([^']+)':'([a-f0-9]{64})'", (DOCS / 'sources.js').read_text()):
        assert sha256((DOCS / name).read_bytes()).hexdigest() == digest, name
    assets = parsed(HERE / 'assets.json')
    for name in ('LICENSE', 'so101_new_calib_camera.xml'):
        assert sha256((DOCS / name).read_bytes()).hexdigest() == assets['model/'+name]
    assert len(reference) == 45
    cases = [str(n) for n in (*range(200, 220), *range(300, 320))] + [f'{n}r' for n in range(300, 305)]
    matched = Counter()
    for layout in cases:
        for pair in PAIRS:
            key = f'{layout}-{pair}'
            scene, policy = pair.split('-')
            row = results[key]
            sensor = models[scene][layout]
            assert row['images'] == sensor['pair'] and row['rgb'] == sensor['rgb'] and row['rgbMatches'], key
            assert row['stagesMatch'] and row['rows'] == row['frames']+1, key
            assert row['contacts'] == 0 and row['first'] == -1 and row['both'] == row['nativeBoth'], key
            assert row['worst']['time'] == 0, key
            assert row['native']['estimate'] == row['chrome']['estimate'], key
            assert row['native']['passed'] == row['chrome']['passed'], key
            assert row['native']['peak'] == reference[layout][pair]['height'], key
            assert row['native']['passed'] == reference[layout][pair]['pass'], key
            assert row['native']['duration'] == row['frames']/50, key
            assert row['ulp'] <= 4, key
            if 'nativeMatchesPublication' in row:
                assert row['nativeMatchesPublication'] and reference[layout][pair]['published']
                matched['published'] += 1
            if scene == 'v1' and 'controls' in row:
                other = results[f'{layout}-v2-{policy}']
                for place in ('native','chrome'):
                    if row['controls'][place] == other['controls'][place]:
                        matched[place] += 1
            if pair == 'v2-v1' and not layout.endswith('r'):
                assert row['both'] == 0 and row['chrome']['peak'] == 0, key
    assert matched['published'] == 40
    if 'acrossGeometry' in data:
        assert matched['native'] == matched['chrome'] == 90
        print('Controlled comparisons:', data['acrossGeometry'])
    for pair, expected in PAIRS.items():
        batch = [row for key,row in results.items() if key.endswith(pair)]
        assert len(batch) == 45
        ns = tuple(sum(row['chrome']['passed'] for key,row in results.items()
                       if ('r-' in key) == flip and key.endswith(pair)) for flip in (False, True))
        assert ns == expected, (pair, ns)
        print(pair, 'original yaw', ns[0], '/ 40, +180°', ns[1], '/ 5')
    fields = Counter(tuple(v['fields']) for v in results.values())
    print('Non-identical fields:', fields)
    print('20 ms intervals:', sum(r['frames'] for r in results.values()))
    print('Source stops:', sum(r['stops'] for r in results.values()))
    for name in ('part_m','rotation','qpos','qvel','control','time'):
        print(name, max((v['worst'][name], k, v['at'][name]) for k,v in results.items()))
    if second:
        ref = parsed(second)
        assert data['summary'] == ref['summary'] and data['logged'] == ref['logged']
        for key, row in results.items():
            alternate = ref['runs'][key]
            assert row == alternate, key
        print('Both browser modes have the same 180 recorded comparisons.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path, nargs='?', default=HERE / 'checks.json')
    parser.add_argument('second', type=Path, nargs='?')
    args = parser.parse_args()
    audit(args.file, args.second)
