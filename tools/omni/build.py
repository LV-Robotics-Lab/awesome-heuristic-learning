"""Build the monochrome Fisher encoder with the 105 × 105 Omniglot view schedule."""
from pathlib import Path
import subprocess
import tempfile
import os

here = Path(__file__).resolve().parent
base = here.parent / "four-cv"
out = here.parents[1] / "docs/lab/omni/omni.wasm"
source = (base / "fashion.cpp").read_text()

# Share the image pyramid, 512-component encoder, Fisher moments and
# mirror combination. Remove Fashion's classifier and fixed input size.
def replace(old, new):
    global source
    assert source.count(old) == 1, old
    source = source.replace(old, new)

replace("input[784]", "input[105*105]")
replace("int w=28-margin*2", "int w=105-margin*2")
replace("b=(j+1<w)*28", "b=(j+1<w)*105")
replace("input+(j+margin)*28", "input+(j+margin)*105")
replace("enlarge(base,0,gamma[j])", "enlarge(base,3-j,gamma[j])")
replace("enlarge(views[8],1,.83f)", "enlarge(views[8],4,.83f)")
source = source[:source.index("    memcpy(table,head")] + source[source.index("}\nAPI(makeViews)"):]
source = source[:source.index("API(center)")] + """
API(supportViews) uint8_t* supportViews(){
    return views[0];
}
API(supportVector) float* supportVector(){
    return combined;
}
API(queryVector) float* queryVector(){
    normalize(sumFeatures,F);
    for(auto &x:sumFeatures)x=half(x);
    return sumFeatures;
}
"""
with tempfile.TemporaryDirectory() as work:
    src = Path(work) / "omni.cpp"
    src.write_text(source)
    clang = Path(os.environ["WASI_SDK_PATH"]) / "bin/clang++"
    subprocess.run([clang, src, "-I", base, "-std=c++17", "-O3", "-ffp-contract=off",
                    "-msimd128", "-mbulk-memory", "-fno-exceptions", "-fno-rtti",
                    "-fno-math-errno", "-mexec-model=reactor", "-Wl,--strip-all",
                    "-o", out], check=True)
    out.chmod(0o644)
