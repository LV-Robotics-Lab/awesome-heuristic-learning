"""Play original 6.3 selected in Chrome against a running Pachi 12.90.

Only the GTP transport for Skill19 changes. The original referee, Pachi
command, seeds, color swap and adjudication are those of the pinned arena.
"""
import argparse
import contextlib
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
SOURCES = {
    'match.py': '956b9ae4b97cca27bae511bde1fc5d88829fe2662c7910c6bc5a626a14611469',
    'arena.py': '1584522fc6e73b552acc99d7b2ceb3d30840aa86957c3fc8ae3a3675fd8ade7c',
    'gtp.py': '225e8a920f00cfbe6336656d2e378e7ee32adeb50a719ebaab70080c3dbfe66c',
    'referee.py': '942b01df3d52bc608d25916df8791460d2611c200fc44eee7c23208d63ca6ac2',
    '6.3/cold.csv.gz': '59e6c66169983c60f1de19ebe0eb0a2079a6f9c3768d4b6c2981924aa34b6449',
    '6.3/selected/policy.bin': 'ea883da4839bded3da23e964e229970afcbc8655b65bc8b75e21fef4a2d73bec',
    'opponents.sha256': 'e2e121b3295319de7bccd088b3e3ed7234a252878ea8ded9941fc48d3fb2358d',
}


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


class Client:
    """One outstanding GTP request at a time, sent to the site engine."""
    def __init__(self, policy):
        self.process = subprocess.Popen(
            ['node', str(HERE / 'live.mjs'), str(policy)],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.identity = self.read()

    def read(self):
        value = self.process.stdout.readline()
        if not value:
            raise RuntimeError('The browser closed before answering')
        return json.loads(value)

    def ask(self, command):
        print(json.dumps(command), file=self.process.stdin, flush=True)
        return self.read()

    def close(self):
        self.process.stdin.close()
        try:
            self.process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            self.process.kill()
            self.process.wait()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('go', type=Path)
    parser.add_argument('pachi', type=Path, help='Directory containing the executable and four data files')
    parser.add_argument('output', type=Path)
    parser.add_argument('--begin', type=int, default=0, help='First pair index, zero based')
    parser.add_argument('--end', type=int, default=256, help='End pair index, exclusive')
    args = parser.parse_args()
    go, pachi, out = (p.resolve() for p in (args.go, args.pachi, args.output))
    if not __debug__:
        raise RuntimeError('Python assertions are required')
    assert 0 <= args.begin < args.end <= 256
    for filename, expected in SOURCES.items():
        if digest(go / filename) != expected:
            raise ValueError('Wrong upstream input '+filename)
    binaries = {name: code for code, name in
                (line.split() for line in (go / 'opponents.sha256').read_text().splitlines())}
    for filename in ('patterns_mm.gamma', 'patterns_mm.spat', 'joseki19.gtp', 'josekifix.gtp'):
        assert digest(pachi / filename) == binaries[filename], filename
    os.chdir(pachi)
    os.environ['PATH'] = str(pachi) + os.pathsep + os.environ['PATH']
    sys.path.insert(0, str(go))
    import match
    import arena
    from gtp import Gtp
    seeds = match.seed_panels('6.3', 'final')['pachi']
    policy = go / '6.3/selected/policy.bin'
    with contextlib.closing(Client(policy)) as client:
        class Player:
            def __init__(self, command):
                assert command == ['browser', '--seed', command[2], '--visits', '3072', '--policy', str(policy)]
                client.ask(int(command[2]))

            def ask(self, command):
                return client.ask(command)

            def close(self):
                pass  # The next session resets the game in the same browser.
        arena.Gtp = lambda cmd: Player(cmd) if cmd[0] == 'browser' else Gtp(cmd)
        info = dict(**client.identity, pachi=digest(pachi / 'pachi'), bridge=digest(HERE / 'live.mjs'))
        print('Versions', info, 'original opponent hash', info['pachi'] == binaries['pachi'], flush=True)
        done = {}
        if out.exists():
            for line in out.read_text().splitlines():
                row = json.loads(line)
                i = row['id']
                assert 0 <= i < 512 and i not in done and row['versions'] == info
                assert seeds[i//2] == row['seed'] and row['side'] == 'BW'[i % 2]
                done[i] = row
        with out.open('a') as f:
            for pair in range(args.begin, args.end):
                indices = [2*pair, 2*pair+1]
                if all(i in done for i in indices):
                    continue
                # An interruption after Black must not replace that game's result.
                seed = seeds[pair]
                if indices[0] in done:
                    commands = [['browser', '--seed', str(seed), '--visits', '3072', '--policy', str(policy)],
                                match.opponent('pachi', seed ^ 0x1A2B3C4D, None)]
                    games = [arena.play('pachi', seed, 'W', 0, commands, 3072)]
                else:
                    games = match.play_pairs('pachi', [seed], None, 'browser', policy)
                for game in games:
                    i = pair*2 + int(game['side'] == 'W')
                    assert game['seed'] == seed and i not in done
                    if game.get('error_at') in ('start','own'):
                        raise RuntimeError(game['error'])
                    # Preserve unfinished games and disagreements in the denominator.
                    # The browser reports elapsed search time, not processor time.
                    for k in ('cpu','max_cpu'):
                        if k in game:
                            game[k.replace('cpu','search_seconds')] = game.pop(k)
                    game.update(id=i, versions=info)
                    print(json.dumps(game, separators=(',', ':')), file=f, flush=True)
                    done[i] = game
                    print(i, seed, game['side'], len(game['moves']), game['result'],
                          game['agreement'], game.get('diff'), time.strftime('%H:%M:%S',time.gmtime()),flush=True)


if __name__ == '__main__':
    main()
