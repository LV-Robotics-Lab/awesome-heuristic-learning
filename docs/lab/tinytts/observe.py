"""Observe the upstream speech programs. The original files stay byte-for-byte intact."""
import base64
import hashlib
import json
import math
import re
import sys
from pathlib import Path

HASHES = {
    'zh_tts.py': '868a85c6054fbb36140648f214206a80abb45929386f767565a6913b8ce51882',
    'demo.py': '735afbead9af5b0761dc6eecc4ccbf3f83e272a88b324e6c23c8b102fa96bd50',
    'tts999_v3.py': 'fd7c043407c0d11712cb8380adf58d2ccf688891d4bc66a77e108b06427a1774',
}


def instrument(file, event):
    raw = Path(file).read_bytes()
    assert hashlib.sha256(raw).hexdigest() == HASHES[file], file
    src = raw.decode().split('\n')
    if file == 'zh_tts.py':
        for i in [471, 473, 485, 502, 511, 549, 559, 561, 581]:
            src[i-1] += ';_observe()'
        src[581] = src[581].replace('return _wav(o)', '_result=_wav(o);_observe();return _result')
    if file == 'tts999_v3.py':
        for i in [3, 4, 7, 8]:
            src[i-1] += ';_observe()'
        src[5] = src[5].replace(';continue', ';_observe();continue')
        src[8] += ';_observe()'  # Inline loop, sampled only when j == m-1.
        src[9] = src[9].replace(';return y/std(y)/7', ';_result=y/std(y)/7;_observe();return _result')
    if file == 'demo.py':
        src[123] = src[123].replace('return ', '_observe();return ')
        src[154] += ';_observe()'
    env = dict(__name__='source', __file__=file, _observe=event)
    exec(compile('\n'.join(src), file, 'exec'), env)
    return env


class Run:
    def __init__(self):
        self.events, self.calls, self.parts = [], {}, []
        self.index = 0

    def path(self, f):
        chain = []
        while f and f.f_code.co_filename in HASHES:
            chain.append(f.f_code.co_name)
            f = f.f_back
        return ' › '.join(reversed(chain))

    def count(self, frame, what, result):
        if what == 'call' and frame.f_code.co_filename in HASHES and not frame.f_code.co_name.startswith('<'):
            p = self.path(frame)
            self.calls[p] = self.calls.get(p, 0) + 1

    def stop(self, frame, value, **fields):
        self.events.append(dict(pos=frame.f_lineno, cycle=1, owner=self.path(frame),
                                calls=[dict(path=k, n=v) for k, v in self.calls.items()],
                                value=value, **fields))
        self.calls.clear()

    def pcm(self, wav):
        e = self.events[-1]
        e.update(last=True, cycleEnd=True, pcm=base64.b64encode(wav[44:]).decode(),
                 hash=hashlib.sha256(wav).hexdigest(), samples=(len(wav)-44)//2)
        assert len(wav) == e['samples']*2+44 and wav[:4] == b'RIFF'

    def tiny(self):
        f = sys._getframe(1)
        p, v = f.f_lineno, f.f_locals
        if p == 471:
            self.stop(f, f"{len(v['c2p'])} · {len(v['trj'])} / {len(v['et'])}")
        elif p == 473:
            if not v['cls']:
                raise ValueError('empty')
            self.stop(f, str(len(v['cls'])))
        elif p == 485:
            self.stop(f, f"{v['c']} · #{v['sd']} · T{v['tn']}", focus=v['c'])
        elif p == 511:
            self.stop(f, f"#{v['pid']} · st={v['st']}", focus=f"#{v['pid']}")
        elif p in (502, 549):
            zh = p == 502
            fr = v['sf'] if zh else v['pf_']
            end = len(v['fs']) + (0 if zh else len(v['wf']))
            a = dict(label=v['c'] if zh else f"#{v['pid']}", tone=v['tn'] if zh else None,
                     stress=None if zh else v['st'], start=(end-len(fr))*128, end=end*128,
                     pitch=[round(x[3], 2) for x in fr])
            self.parts.append(a)
            self.stop(f, f"{a['label']} · {len(fr)} × 8 ms", add=a)
        elif p == 559:
            self.stop(f, f"{v['nf']} × 128 + 256", samples=len(v['o']))
        elif p in (561, 581) and self.index < len(self.parts):
            # A phone may consist entirely of gated frames. No L581 for those.
            while self.index < len(self.parts) and v['ts'] >= self.parts[self.index]['end']:
                self.index += 1
            if self.index >= len(self.parts):
                return
            a = self.parts[self.index]
            if p == 561 and v['ts'] == a['start']:
                hz = [round(x, 2) for x in v['f0s'][a['start']//128:a['end']//128]]
                self.stop(f, f"{a['label']} · {min(hz):.0f}–{max(hz):.0f} Hz", pitch=hz, index=self.index)
            # Skip silently gated frames. Observe each unit after its last active frame.
            if p == 581 and v['ts'] >= a['start'] and all(x[2] < .003 for x in v['fs'][v['fi']+1:a['end']//128]):
                self.stop(f, f"{a['label']} · {v['te']} / {len(v['o'])}", index=self.index,
                          signal=peaks(v['o'][a['start']:a['end']]))
                self.index += 1
        elif p == 582:
            self.stop(f, f"{len(v['o'])} × 16 bit")
            self.pcm(v['_result'])

    def short(self):
        f = sys._getframe(1)
        p, v = f.f_lineno, f.f_locals
        if p == 124:
            self.tokens = [x for x in v['out'] if x[0].isalpha()]
            self.stop(f, ' '.join(v['out']))
        elif p == 3:
            self.stop(f, str(v['B'].shape).replace(', ', ' × '))
        elif p == 4:
            self.stop(f, v['s'], change=v['x'].replace(':',' → ') or '−')
        elif p == 6:
            self.stop(f, f"9 × 125 · {len(v['F'])}")
        elif p == 7:
            self.start = len(v['F'])
            self.stop(f, f"k={v['k']} · t={v['t']} · m={v['m']}", focus=self.tokens[self.index])
        elif p == 8:
            self.stop(f, f"{len(v['F'])-self.start} × 125")
        elif p == 9 and v['j'] == v['m']-1:
            frames = v['F'][self.start:]
            label = self.tokens[self.index]
            a = dict(label=label, tone=int(label[-1]), start=self.start*125, end=len(v['F'])*125,
                     pitch=[pitch(x[-1]) for x in frames])
            self.parts.append(a)
            self.index += 1
            self.stop(f, f"{label} · {len(frames)} × 125", add=a)
        elif p == 10:
            # Use the program's smoothed and interpolated control at each frame boundary.
            curves = [[pitch(v['p'][i]) for i in range(a['start'], a['end'], 125)] for a in self.parts]
            self.stop(f, f"{v['N']} → {len(v['y'])}", curves=curves, samples=len(v['y']))
        elif p == 155:
            self.stop(f, f"{len(v['pcm'])} × 16 bit")


def pitch(p):
    # Phase increment .4*s radians/sample, s=.26*2**p, sr=16,000 Hz.
    return round(.4*.26*2**float(p)*16000/(2*math.pi), 2)


def peaks(samples):
    return [round(max(abs(x) for x in samples[i:i+32]), 6) for i in range(0,len(samples),32)]


def render(text, short=False):
    run = Run()
    if short:
        import numpy as np
        demo = instrument('demo.py', run.short)
        engine = instrument('tts999_v3.py', run.short)
        tokens = demo['tokenize_pinyin'](text)
        syllables = [x for x in tokens if x not in demo['PUNCT_TO_ID']]
        if not 1 <= len(syllables) <= 12 or len(tokens)>20:
            raise ValueError('pinyin')
        for tok in syllables:
            if not re.fullmatch('[a-zA-ZüÜ]{1,6}[1-5]', tok) or demo['split_mandarin_syllable'](tok)[1] not in demo['FINALS']:
                raise ValueError('pinyin')
        np.random.seed(12)
    else:
        engine = instrument('zh_tts.py', run.tiny)
        if len(text)>24 or not re.search('[A-Za-z一-鿿]',text):
            raise ValueError('empty')
    saved = sys.getprofile()
    try:
        sys.setprofile(run.count)
        if short:
            norm = demo['pinyin_to_993b_str'](text)
            out = engine['say'](norm)
            tmp = Path('speech.wav')
            demo['save_wav'](tmp,out,16000)
            run.pcm(tmp.read_bytes())
            tmp.unlink()
        else:
            engine['synthesize'](text)
    finally:
        sys.setprofile(saved)
    assert run.events[-1]['last']
    return run.events


def run_phrase(text, short):
    try:
        return json.dumps(render(text, short), separators=(',',':'))
    except ValueError as e:
        if str(e) in ('empty','pinyin'):
            return json.dumps({'error':str(e)})
        raise
