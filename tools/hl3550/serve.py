"""Loopback server for the generated site and the isolated validation worker."""
import argparse
from http.server import HTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


class Local(SimpleHTTPRequestHandler):
    timeout = .5

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def send_head(self):
        path = Path(super().translate_path(self.path)).resolve()
        if not path.is_relative_to(ROOT/'docs') and path not in {ROOT/'tools/hl3550/probe.mjs',ROOT/'tools/hl3550/blank.html'}:
            return self.send_error(404)
        return super().send_head()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port', type=int, default=8000)
    args = parser.parse_args()
    with HTTPServer(('127.0.0.1', args.port), Local) as server:
        print(f'http://127.0.0.1:{args.port}/docs/?task=impact&layout=10000&revision=perturbed#hl3550', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
