"""Serve the docs on loopback with the local VMAS Transport source."""
from hashlib import sha256
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit
from importlib.util import find_spec
from io import BytesIO
import argparse

ROOT = Path(__file__).resolve().parents[2]


class Local(SimpleHTTPRequestHandler):
    timeout = .4
    module = b''

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        if urlsplit(self.path).path == '/docs/lab/transport/transport-1.5.2.py':
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain')
            self.send_header('Content-Length', str(len(self.module)))
            self.end_headers()
            return BytesIO(self.module)
        path = Path(super().translate_path(self.path)).resolve()
        if not path.is_relative_to(ROOT/'docs') and path != ROOT/'tools/transport/probe.mjs':
            return self.send_error(404)
        return super().send_head()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    module = Path(find_spec('vmas').origin).parent / 'scenarios/transport.py'
    Local.module = module.read_bytes()
    if sha256(Local.module).hexdigest() != '0c1dff43cb46b351d7180c6cfcde1a14cff231d85563a03895a57dae8efd8aaa':
        raise ValueError('Expected the VMAS 1.5.2 Transport module')
    with HTTPServer(('127.0.0.1', args.port), Local) as server:
        print(f'http://127.0.0.1:{args.port}/docs/?transportAssets=local#kori-transport', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
