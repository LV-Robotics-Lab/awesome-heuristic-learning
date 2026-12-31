"""Fetch source archives into a private build directory. Run under Python 3.11.4+."""
from pathlib import Path
import hashlib
import shutil
import tarfile
import urllib.request
from http.client import IncompleteRead

URLS = {
    'vamp': ('https://codeload.github.com/KavrakiLab/vamp/tar.gz/7a5052da0565ac17825af217ea82978ad46b28f6',
             'f98eed5f7bf0c19edee8f6e7ea93d531c16731bda2e5bfbd6e8137cc41b1ec41'),
    'deps/nigh': ('https://codeload.github.com/KavrakiLab/nigh/tar.gz/97130999440647c204e0265d05a997dbd8da4e70',
                  '76d9b42da8d14f09d61331d786c1fda5bfd8fe2756cc7144e1c8482c44c7bd41'),
    'deps/pdq': ('https://codeload.github.com/orlp/pdqsort/tar.gz/b1ef26a55cdb60d236a5cb199c4234c704f46726',
                 '1df2463f94ebd926f402e7bcd92bf4a16f7a35732080a607fe4716888f1edbb5'),
    'deps/eigen': ('https://gitlab.com/libeigen/eigen/-/archive/3.4.0/eigen-3.4.0.tar.gz',
                   '8586084f71f9bde545ee7fa6d00288b264a2b7ac3607b974e54d13e7162c1c72')
}
SOURCE = 'https://raw.githubusercontent.com/giogio444/heuristic-learning/6172f08db58723af49ecdb24c9fa491bbb4c5415/'
FILES = {
    'compact/baxter.cpp': 'aa7e65b3acd8637b8898dc2bf802f04135ce73fca1c0463f0a579f3461acab09',
    'evidence/shelf.json': '6e4e9f3678317401eb1da865b6b0731f84001fd4d91a0121f89caabd02f62011'
}


def acquire(url, path, expected):
    path.parent.mkdir(exist_ok=True, parents=True)
    if not path.exists():
        tmp = path.with_suffix(path.suffix + '.part')
        for retry in range(3):
            try:
                with urllib.request.urlopen(url, timeout=120) as source, tmp.open('wb') as target:
                    shutil.copyfileobj(source, target)
                if hashlib.sha256(tmp.read_bytes()).hexdigest() != expected:
                    raise ValueError('Source digest mismatch for ' + url)
                tmp.replace(path)
                return
            except (OSError, IncompleteRead):
                if retry == 2:
                    raise
            finally:
                tmp.unlink(missing_ok=True)
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError('Source digest mismatch for ' + str(path))


if __name__ == '__main__':
    for name, (url, digest) in URLS.items():
        archive = Path(name+'.tgz')
        acquire(url, archive, digest)
        target = Path(name)
        if target.exists():
            continue
        with tarfile.open(archive) as f:
            root = f.getmembers()[0].name.split('/')[0]
            f.extractall(path=target.parent, filter='data')
            (target.parent/root).rename(target)
    for name, digest in FILES.items():
        acquire(SOURCE+name, Path(name), digest)
    with tarfile.open('vamp/resources/baxter/problems.tar.bz2') as f:
        f.extractall(path='shelf', filter='data')
