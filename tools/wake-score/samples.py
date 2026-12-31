"""Select unchanged PCM examples from the canonical 12-class GSC test archive."""
import hashlib
import io
import json
from pathlib import Path
import sys
import tarfile
import wave

ROOT = Path(__file__).resolve().parents[2] / "docs/lab/wake-score"
GSC = "https://storage.googleapis.com/download.tensorflow.org/data/speech_commands_test_set_v0.02.tar.gz"
SHA = "cc2a00c1147c2254e9be3fa0f779d8c17421dc349b86366567a8edfa9acd51df"
POST = "920ede2811a09312df51589e66c308824c347b2a855e239bcaca832113450f30"
LABELS = "yes no up down left right on off stop go _silence_ bird".split()


def sha(b):
    return hashlib.sha256(b).hexdigest()


def original():
    code = (ROOT / "f.py.txt").read_bytes()
    assert len(code) == 271 and sha(code) == POST
    ns = {}
    exec(compile(code, "f.py.txt", "exec"), ns)
    return ns["f"]


def samples(archive):
    with open(archive, "rb") as stream:
        assert hashlib.file_digest(stream, "sha256").hexdigest() == SHA
    with tarfile.open(archive, "r|gz") as tar:
        for info in tar:
            if not info.name.endswith(".wav"):
                continue
            path = info.name.removeprefix("./")
            label, file = path.split("/")
            if label == "_unknown_":
                label = file.split("_")[0]
            wav = tar.extractfile(info).read()
            with wave.open(io.BytesIO(wav)) as reader:
                assert (reader.getframerate(), reader.getnchannels(), reader.getsampwidth()) == (16000, 1, 2)
                pcm = reader.readframes(reader.getnframes())
                assert 0 < len(pcm) <= 32000
            yield path, label, wav, pcm


def extract(archive):
    dst = ROOT / "samples"
    dst.mkdir(exist_ok=True)
    picked, marvin = {}, []
    count = 0
    for path, label, wav, pcm in samples(archive):
        count += 1
        item = (path, label, wav, len(pcm) // 2)
        if label == "marvin":
            marvin.append(item)
        elif label in LABELS and len(pcm) == 32000 and (label not in picked or path < picked[label][0]):
            picked[label] = item
    assert count == 4890 and len(marvin) == 11 and set(picked) == set(LABELS)
    summary = []
    for i, (path, label, wav, n) in enumerate(sorted(marvin) + [picked[k] for k in LABELS]):
        key = f"marvin-{i+1:02}" if label == "marvin" else label.strip("_")
        (dst / f"{key}.wav").write_bytes(wav)
        summary.append(dict(key=key, word=label, path=path, samples=n, sha256=sha(wav)))
    with tarfile.open(archive) as t:
        for item in ["LICENSE", "README.md"]:
            (dst / item).write_bytes(t.extractfile("./" + item).read())
    (dst / "clips.json").write_text(json.dumps(summary, indent=2) + "\n")
    print(len(summary), "unchanged recordings", count, "test files")


if __name__ == "__main__":
    extract(sys.argv[1])
