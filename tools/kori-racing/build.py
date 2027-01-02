from pathlib import Path
import hashlib,os,subprocess,tempfile
here=Path(__file__).resolve().parent
out=here.parents[1]/'docs/lab/kori-racing/sensor.wasm'
camera=(here.parent/'drive/camera.cc').read_bytes()
assert hashlib.sha256(camera).hexdigest()=='ebd32736e3747ac3cd46b2cf827e40dbb481ff509d31d5c23e2e5760170b7887'
with tempfile.TemporaryDirectory() as d:
    proj=camera.decode().replace('720','780').split('void scaleDown()')[0]
    proj+='}\nAPI(labels) uint8_t* labels(){return status;}\nAPI(polygons) double* polygons(){return &mesh[0][0];}\n'
    (Path(d)/'projection.inc').write_text(proj)
    subprocess.run([os.environ.get('WASI_CXX','wasm32-wasip1-clang++'),'-O3','-ffp-contract=off','-std=c++17',
      '-fno-exceptions','-fno-rtti','-mexec-model=reactor','-Wl,--strip-all,--threads=1,--initial-memory=4194304',
      '-I',d,here/'sensor.cc','-o',out],check=True)
out.chmod(0o644)
