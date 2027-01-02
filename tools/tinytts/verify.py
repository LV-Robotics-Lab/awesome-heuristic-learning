"""Compare original output, sample boundaries and traces. Run in a temporary directory."""
import hashlib
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LAB = ROOT / 'docs/lab'
CASES = {
    'tinytts': ['你好世界', '你好，Hello', 'Hello world!', '今天星期几？', '妈妈买米', 'Hello'],
    'tts993': ['ni3 hao3 shi4 jie4', 'ma1 ma2 ma3 ma4', 'ni3 hao3 ma5 ?',
               'qing3 wen4 tu2 shu1 guan3 zen3 me5 zou3 ?', 'ai4 zhong1 guo2'],
}


def verify(key='tinytts'):
    sys.path.insert(0, str(LAB/'tinytts'))
    import observe
    short = key == 'tts993'
    src = LAB/key
    sys.path.insert(0, str(src))
    paths = ['demo.py', 'tts999_v3.py'] if short else ['zh_tts.py']
    output = {'hashes': {p: observe.HASHES[p] for p in paths}, 'rate': 16000, 'cases': []}
    if short:
        import demo
        import numpy as np
        import tts999_v3
        output.update(seed=12, numpy=np.__version__)
    else:
        import zh_tts
    old = Path.cwd()
    with tempfile.TemporaryDirectory() as td:
        try:
            os.chdir(td)
            for p in paths:
                shutil.copy(src/p, p)
            for text in CASES[key]:
                if short:
                    np.random.seed(12)
                    values = tts999_v3.say(demo.pinyin_to_993b_str(text))
                    demo.save_wav(Path('oracle.wav'), values, 16000)
                    wav = Path('oracle.wav').read_bytes()
                else:
                    wav = zh_tts.synthesize(text)
                events = observe.render(text, short)
                e = events[-1]
                assert e['hash'] == hashlib.sha256(wav).hexdigest()
                parts = [x['add'] for x in events if 'add' in x]
                end = 0
                for part in parts:
                    assert end <= part['start'] < part['end'] <= e['samples']
                    assert (part['end']-part['start']) == (125 if short else 128)*len(part['pitch'])
                    end = part['end']
                if not short:
                    assert len(parts) == sum('signal' in op for op in events)
                    assert sum(p['n'] for op in events for p in op['calls'] if p['path']=='synthesize › _mp')>0
                output['cases'].append(dict(text=text, samples=e['samples'], sha256=e['hash'],
                    boundaries=[[p['label'],p['start'],p['end']] for p in parts],
                    trace=[x['pos'] for x in events]))
                print(text, e['samples'], e['hash'][:12], len(parts))
        finally:
            os.chdir(old)
    dest = ROOT/'tools'/key/'verified.json'
    if '--write' in sys.argv:
        dest.write_text(json.dumps(output,ensure_ascii=False,indent=2)+'\n')
    else:
        expected = json.loads(dest.read_text())
        for field in ('hashes','rate','cases'):
            assert output[field]==expected[field], field


if __name__ == '__main__':
    verify()
