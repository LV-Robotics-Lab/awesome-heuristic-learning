"""Compare the frozen C++ classifier with the browser trace on identical images.

Usage: python3 native.py SOURCE INPUT_IMAGES MODEL
SOURCE contains primary.hpp, digit.hpp and stroke.hpp from the pinned commit.
INPUT_IMAGES is the original t10k-images-idx3-ubyte.gz archive or raw pixel bytes.
MODEL is the raw 5,576-byte file, or the author's offline demo HTML.
The latter is read as data only.
"""
import argparse
import base64
import gzip
import hashlib
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory


def check(blob, digest):
    if hashlib.sha256(blob).hexdigest() != digest:
        raise ValueError(f"Expected SHA-256 {digest}")
    return blob


def native(source, data, model):
    with TemporaryDirectory() as folder:
        stage = Path(folder)
        for file, sha in {
            "primary.hpp": "ea39c6badc0c65fb3de0bda24268f0103d17d88f8034179c5887fd482cc1cd0b",
            "digit.hpp": "65184309485801dc9cd81d0b664fd0ee759e7046f68a143ce45060c078203da9",
            "stroke.hpp": "f8bbfce669a73a953fd2a965548901ac5f0101b53230e35fff1269c57c523fc1",
        }.items():
            text = check((source / file).read_bytes(), sha).decode().splitlines(True)
            if file == "stroke.hpp":
                text.insert(138, "    capture(part);\n")
                text.insert(133, "        capture(row);\n")
            if file == "digit.hpp":
                text.insert(83, "    capture(z); capture(s);\n")
                text.insert(55, "    capture(bins);\n")
            (stage / file).write_text("".join(text))
        (stage / "measure.cpp").write_text("""
#include <cstdio>
template<class T> void capture(T &x){ std::fwrite(&x,sizeof x,1,stdout); }
#include "primary.hpp"
alignas(16) Byte model[model_bytes], pixels[784];
int main() {
    if (std::fread(model,model_bytes,1,stdin)!=1) return 2;
    while (std::fread(pixels,784,1,stdin)) std::fputc(digit(pixels,model),stdout);
    return 0;
}
""")
        subprocess.run(["c++", "-std=c++17", "-O3", "-DPORTABLE", "-fno-strict-aliasing",
                        "measure.cpp", "-o", "measure"], cwd=stage, check=True)
        output = subprocess.run(["./measure"], input=model+data, stdout=subprocess.PIPE,
                                cwd=stage, check=True).stdout
    if len(output) != 8681 * 10000:
        raise ValueError("Unexpected trace length")
    early, late = hashlib.sha256(), hashlib.sha256()
    for i in range(0, len(output), 8681):
        early.update(output[i:i+7168])
        late.update(output[i+7168:i+8680])
    return dict(predictions=hashlib.sha256(output[8680::8681]).hexdigest(),
                row_part=early.hexdigest(), bins_z_scores=late.hexdigest())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ["source", "images", "model"]:
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    pixels = args.images.read_bytes()
    if pixels.startswith(b"\x1f\x8b"):
        pixels = gzip.decompress(pixels)[16:]
    check(pixels, "6d87418db22cc8025d05968bec9bd5c3932904b23485740db143a061a2c9d161")
    model = args.model.read_bytes()
    if len(model) != 5576:
        module = base64.b64decode(re.search(rb"atob\('(AGFz[A-Za-z0-9+/=]+)'\)", model)[1])
        check(module, "7198dc44cd92e4b40534ba35a0105f0ce18bc2f49bfaa7512f2c1a7bc3b3e7a7")
        model = module[module.index(bytes.fromhex("c4971400bacd28008a5d1200105afaff")):][:5576]
    check(model, "2578fe1cebe671a2bfb23b1b63ef5eb7ced120b510a81082215a4916015190b4")
    print(json.dumps(native(args.source, pixels, model), indent=2))
