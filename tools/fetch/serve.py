"""Serve a local Fetch demo using a separate verified Gymnasium Robotics wheel."""
import argparse
from hashlib import sha256
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import re
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
SHA = 'f60b818e940ccf996f2dd54547b50b71fc0313772dd957d1bbc6bdc48fa0da45'


class Local(SimpleHTTPRequestHandler):
    timeout = .4
    wheel = b''

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        name = urlsplit(self.path).path
        if name == '/docs/lab/fetch/gym.whl':
            m = re.fullmatch(r'bytes=(\d+)-(\d+)', self.headers.get('Range', ''))
            if m is None:
                return self.send_error(416)
            start, stop = map(int, m.groups())
            if not (0 <= start <= stop < len(self.wheel)):
                return self.send_error(416)
            import io
            self.send_response(206)
            self.send_header('Content-Type', 'application/octet-stream')
            self.send_header('Content-Length', str(stop - start + 1))
            self.send_header('Content-Range', f'bytes {start}-{stop}/{len(self.wheel)}')
            self.end_headers()
            return io.BytesIO(self.wheel[start:stop+1])
        file = Path(super().translate_path(self.path)).resolve()
        if not file.is_relative_to(ROOT / 'docs') and file != ROOT / 'tools/fetch/probe.mjs':
            return self.send_error(404)
        return super().send_head()


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('wheel', type=Path)
    p.add_argument('--port', type=int, default=8000)
    args = p.parse_args()
    Local.wheel = args.wheel.read_bytes()
    if sha256(Local.wheel).hexdigest() != SHA:
        raise ValueError('Expected the Gymnasium Robotics 1.4.3 wheel from PyPI')
    server = HTTPServer(('127.0.0.1', args.port), Local)
    print(f'http://127.0.0.1:{args.port}/docs/?fetchAssets=local#kori-fetch', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
