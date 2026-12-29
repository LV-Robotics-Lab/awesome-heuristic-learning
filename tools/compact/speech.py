"""Check LotusDecoder's 562-byte program on the specified list and a second test archive.

The official v0.01 training archive contains testing_list.txt with the names
of the spoken clips. The post gives no offsets for its extra silence class.
"""
import argparse
import ast
import csv
import hashlib
import io
import json
from pathlib import Path
import tarfile
import wave
import numpy as np

HERE = Path(__file__).resolve().parent
TARGET = HERE.parents[1] / 'docs/lab/commands'
LABELS = 'yes no up down left right on off stop go _silence_ _unknown_'.split()
HASHES = {
    'golf_formula.py': 'f78aed45b91d89e6889e9780d03350eb7359f580127bde2e482eecea4af9f972',
    'speech_commands_v0.01.tar.gz': '743935421bb51cccdb6bdd152e04c5c70274e935c82119ad7faeec31780d811d',
    'test.tar.gz': '0ccb217235db6b9e12a3ba3436180bac56d488155ce857614d14584d2b6a3546',
}


def checked(path):
    with path.open('rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == HASHES[path.name], path
    return path


def members(archive, wanted):
    # Read regular files only and keep the archive's filenames out of local paths.
    with tarfile.open(archive, 'r|gz', bufsize=1024**2) as stream:
        for member in stream:
            name = member.name.removeprefix('./')
            if member.isfile() and wanted(name):
                yield name, stream.extractfile(member).read()


def filenames(archive):
    for _, data in members(archive, lambda name: name == 'testing_list.txt'):
        print('testing_list.txt', hashlib.sha256(data).hexdigest())
        names = data.decode().splitlines()
        assert len(set(names)) == len(names) and all(name.endswith('.wav') for name in names)
        return set(names)
    raise ValueError('No testing_list.txt')


def run(root, manifest, write):
    program = checked(root / 'golf_formula.py').read_bytes()
    code = compile(program, 'golf_formula.py', 'exec')
    weights, = [c.value for c in ast.walk(ast.parse(program))
                if isinstance(c, ast.Constant) and isinstance(c.value, bytes)]
    assert len(program) == 562 and len(weights) == 183
    archive = checked(root / ('speech_commands_v0.01.tar.gz' if manifest else 'test.tar.gz'))
    pending = filenames(archive) if manifest else None
    output = root / 'manifest' if manifest else root
    output.mkdir(parents=True, exist_ok=True)
    confusion = np.zeros((12, 12), dtype=int)
    examples, rows = {}, []
    closed = bytearray()
    closed_hits = 0
    answers = bytearray()
    with (output / 'pcm.bin').open('wb') as stream:
        for name, content in members(archive, lambda n: n in pending if manifest else n.endswith('.wav')):
            if manifest:
                pending.remove(name)
            with wave.open(io.BytesIO(content)) as wav:
                assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (16000, 1, 2)
                data = wav.readframes(16000)
            signal = np.frombuffer(data, dtype='<i2') / 32768.
            label = name.split('/')[0]
            expected = LABELS.index(label) if label in LABELS else 11
            state = {'X': signal}
            # Some BLAS builds set spurious floating-point flags on matmul.
            # Verify actual finite features and scores on each signal.
            with np.errstate(all='ignore'):
                exec(code, state)
            if 's' in state:
                assert all(np.isfinite(state[k]).all() for k in ('a', 'e', 'h', 's'))
            prediction = state['p']
            confusion[expected, prediction] += 1
            answers.append(prediction)
            stream.write(len(signal).to_bytes(2, 'little') + data)
            if manifest:
                decision = int(state['s'][:10].argmax()) if expected < 10 else 255
                closed_hits += int(decision == expected)
                closed.append(decision)
                rows.append((name, len(answers)-1, LABELS[expected], LABELS[prediction],
                             LABELS[decision] if decision < 10 else ''))
            slot = expected + 12 * int(prediction != expected)
            if slot not in examples or name < examples[slot][0]:
                examples[slot] = (name, content, prediction)
    assert not pending
    (output / 'labels.bin').write_bytes(answers)
    hits, totals = confusion.diagonal(), confusion.sum(axis=1)
    print(archive.name, len(answers), 'correct', hits.sum(), 'overall', hits.sum()/totals.sum(),
          'prediction digest', hashlib.sha256(answers).hexdigest())
    print('per class', hits.tolist(), totals.tolist())
    if manifest:
        assert totals[10] == 0
        print('Core 10', hits[:10].sum(), totals[:10].sum(), hits[:10].sum()/totals[:10].sum(),
              'mean recall', np.mean(hits[:10]/totals[:10]), 'unknown recall', hits[11]/totals[11])
        (output / 'core.bin').write_bytes(closed)
        print('Forced choice among ten words', closed_hits, closed_hits/totals[:10].sum(),
              'closed digest', hashlib.sha256(closed).hexdigest())
        csv_file = HERE / 'speech-list.csv'
        buffer = io.StringIO()
        writer = csv.writer(buffer, lineterminator='\n')
        writer.writerow(['file', 'row', 'label', 'prediction', 'closed_10'])
        writer.writerows(sorted(rows))
        if write:
            csv_file.write_text(buffer.getvalue())
        else:
            assert csv_file.read_text() == buffer.getvalue()
    else:
        print('balanced', np.mean(hits/totals))
    return examples, weights


def save_examples(listed, archive, weights):
    samples = []
    for i in range(24):
        label = i % 12
        name, content, p = (archive if label == 10 else listed)[i]
        assert (label == p) == (i < 12)
        (TARGET/(LABELS[label] + ('-miss' if i >= 12 else '') + '.wav')).write_bytes(content)
        samples.append(dict(file=name, sha=hashlib.sha256(content).hexdigest(), expected=p))
    obj = dict(key=weights.hex(), labels=LABELS, examples=samples)
    (TARGET/'inputs.js').write_text('export const inputs = '+json.dumps(obj, indent=2)+'\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    parser.add_argument('--split', choices=('list', 'archive', 'both'), default='archive')
    parser.add_argument('--write', action='store_true')
    args = parser.parse_args()
    if args.split != 'list':
        archive, weights = run(args.root, False, args.write)
    if args.split != 'archive':
        listed, weights = run(args.root, True, args.write)
    if args.write and args.split == 'both':
        save_examples(listed, archive, weights)
