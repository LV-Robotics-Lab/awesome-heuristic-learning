"""Validate the collection and build a static site data file for file:// or HTTPS."""
from pathlib import Path
from urllib.parse import urlsplit
import csv, hashlib, json, sys, base64
import readme
import illustrations

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
def load(name):
    return json.loads((ROOT / 'data' / (name+'.json')).read_text(encoding='utf-8'))

def pong_results():
    # Keep the score evidence compact. Never serve an emulator or game assets.
    meta = (DOCS / 'lab/pong100/archive.js').read_text().split('=', 1)[1]
    archive = json.loads(meta.strip().rstrip(';'))
    scores = {}
    with (ROOT / 'tools/pong100/scores.csv').open() as f:
        for row in csv.DictReader(f):
            i = int(row['first_round'])
            games = scores.setdefault(i, [])
            assert len(games) == int(row['seed']) and int(row['actions']) > 0
            game = [int(row[k]) for k in ('player','opponent')]
            assert 0 <= min(game) < max(game) == 11
            if i == archive['versions'][-1]:
                assert row['published_trace_identical'] == '1'
            games.append(game)
    assert len(scores) == 19 and set(scores) == set(archive['versions'])
    assert len(archive['versions']) == len(archive['margins']) == 100
    for i, published in zip(archive['versions'], archive['margins']):
        games = scores[i]
        assert len(games) == 30
        assert round(sum(a-b for a,b in games)/30, 2) == published
    return dict(scores=scores, versions=archive['versions'], commit=archive['commit'])


def discussion_links(records):
    # Share links with the catalogue so corrections also reach the essay index.
    items = {}
    for entry in records:
        links = entry.get('links', {})
        if not any(url.startswith('https://x.com/Trinkle23897/status/') for url in links.values()):
            continue
        items[entry['id']] = {k:v for k,v in links.items()
                              if v.startswith('https://x.com/') or k=='Code'}
    (DOCS/'jiayi/posts.js').write_text(
        '// Generated from the catalogue by tools/build.py\nwindow.postLinks = ' +
        json.dumps(items, ensure_ascii=False, indent=2) + ';\n', encoding='utf-8')


def generate():
    entries, media, samples = [load(name) for name in ('entries','media','samples')]
    related, films = load('related'), load('films')
    records = entries + related
    assert len({e['id'] for e in records}) == len(records)
    assert set(films) <= {e['id'] for e in records}
    assert all(e['scope']['kind'] == 'reference' for e in related)
    seen = set()
    for e in records:
        assert (e['category'] in readme.GROUPS and all(v.startswith('https://') for v in e['links'].values())), e['id']
        if e['id'] in films:
            e['films'] = films[e['id']]
            if e['id']=='so101':
                clips = [f['clip'] for f in e['films']]
                assert clips[0]=='overview' and len(clips)==len(set(clips))
                assert all(c.split('/')[0] in ('overview','slots','rings','cube') for c in clips)
            for f in e['films']:
                if 'zhUrl' in f:
                    assert f['zhUrl'].startswith('https://') and f['zhUrl'].endswith('.mp4')
                assert len(f['label']) == 2 and f['source'].startswith('https://')
                assert f['kind'] in ('x','video','gif','audio')
                if f['kind']=='x':
                    assert f['source'].startswith('https://x.com/') and f['source'].split('/')[-1].isdigit()
                else:
                    assert f['url'].startswith('https://') and urlsplit(f['url']).path.endswith(('.gif','.mp4','.webm','.wav'))
                url = f.get('url',f['source'])
                assert url not in seen, url
                seen.add(url)
    assert all(len(e['summary']) == len(e['name']) == 2 and e['links'] for e in entries)
    assert all(v.startswith('https://') for e in entries for v in e['links'].values())
    assert {m for e in entries for m in e.get('media',[])} == set(media)
    assert all(len(s['pixels']) == 784 for s in samples)
    illustrations.generate(samples)
    for e in entries:
        scope=e['scope']
        assert scope['kind'] in readme.SCOPES and len(scope['why'])==2, e['id']
        assert all(scope['why']) and scope['source'].startswith('https://'), e['id']
    discussion_links(records)
    bundle = {'pong':pong_results(), 'pixel':load('pixel'), 'entries': entries, 'related':related, 'media':media, 'samples':samples, 'scopes':readme.SCOPES}
    # Embed the download so it works from file URLs and static hosts alike.
    bundle['bibtex'] = (DOCS / 'awesome-heuristic-learning.bib').read_text(encoding='utf-8').strip()
    bundle['markdown'] = []
    for i, name in enumerate(('README.md', 'README.zh-CN.md')):
        content = readme.render(entries, media, load('results'), i, related, bundle['bibtex'])
        anchor = ('citation', '引用')[i]
        assert f'[![BibTeX](.github/bibtex.svg)](#{anchor})' in content.splitlines()[0]
        assert '\n## ' + ('Citation', '引用')[i] + '\n' in content
        assert content.count('```bibtex\n' + bundle['bibtex'] + '\n```') == 1
        assert (ROOT / '.github/bibtex.svg').is_file()
        (ROOT / name).write_text(content, encoding='utf-8')
        bundle['markdown'].append(content)
    font = base64.b64encode((DOCS/'assets/Geist.woff2').read_bytes()).decode()
    (DOCS / 'assets/font.css').write_text(
        '@font-face{font-family:Geist;src:url(data:font/woff2;base64,' + font +
        ') format("woff2");font-weight:100 900;font-display:swap}\n', encoding='ascii')
    index = DOCS / 'catalog.js'
    index.write_text('// Generated by tools/build.py from data/.\nwindow.catalog = ' +
                     json.dumps(bundle,ensure_ascii=False,separators=(',',':')) + ';\n',encoding='utf-8')
    print(f'{len(entries)} entries, {len(related)} related sources, {len(seen)} official embeds, {len(media)} media, {len(samples)} digit samples')
    if '--verify-media' in sys.argv:
        for key,m in media.items():
            path = DOCS / 'media' / m['file']
            assert path.stat().st_size==m['size'] and hashlib.sha256(path.read_bytes()).hexdigest()==m['sha256'], key
            if 'poster' in m:
                assert hashlib.sha256(path.with_suffix('.jpg').read_bytes()).hexdigest()==m['poster_sha256'], key
        print('Matched all original media and X thumbnails by SHA-256.')
if __name__=='__main__':
    generate()
