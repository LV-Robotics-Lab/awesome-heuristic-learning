"""Generate the Pixel Code Policy media selector from the authors' manifests.

python tools/pixel_media.py                 # retrieve public JSON wrappers
python tools/pixel_media.py local_folder    # pm.js, prwhole.js, prfirst.js
No scripts from the project or the RoboTwin viewer are executed.
"""
import hashlib
import json
from pathlib import Path
import re
import sys
from urllib.request import urlopen

SITE = 'https://jianghanxiao.github.io/pixel-code-policy/'
FILES = {'pm.js':'assets/js/media_index.js', 'prwhole.js':'robotwin/data.js',
         'prfirst.js':'robotwin/assets/videos/first10.js'}
TARGET = Path(__file__).resolve().parents[1] / 'data/pixel.json'

def load(name):
    blob = (Path(sys.argv[1])/name).read_bytes() if len(sys.argv)>1 else urlopen(SITE+FILES[name],timeout=60).read()
    print(FILES[name],hashlib.sha256(blob).hexdigest())
    return json.JSONDecoder().raw_decode(blob.decode().split(' = ',1)[1].lstrip())[0]

def main():
    media, release, inventory = (load(name) for name in FILES)
    clips = {}
    for key,v in media.items():
        assert re.fullmatch(r'[a-z]+:[a-z0-9_]+',key)
        kind,slug = key.split(':')
        clips.setdefault(kind,{})[slug] = v['speed']
    tasks = {}
    correct = available = episodes = 0
    for row in release['tasks']:
        key = row['id']
        assert re.fullmatch(r'[a-z0-9_]+', key)
        assert row['selected_policy_id']=='policy-a'
        selected, = (p for p in row['policies'] if p['id']==row['selected_policy_id'])
        scenes = selected['test']['scenes']
        assert len(scenes) == row['test_episode_count'] == 100
        assert row['test_success_count'] == sum(s['success'] for s in scenes)
        correct += row['test_success_count']
        episodes += len(scenes)
        shots=inventory['tasks'][key]
        assert all(1<=i<=inventory['count'] for i in shots) and len(set(shots))==len(shots)
        available += len(shots)
        # Preserve the original test numbering, including the absent empty cup clip.
        tasks[key] = {'passed':row['test_success_count'],
                      'scenes':[[i, scenes[i-1]['seed'],int(scenes[i-1]['success'])] for i in shots]}
    print('Task videos',len(media),'RoboTwin',len(tasks),available,correct,episodes)
    assert (len(media),len(tasks),available,correct,episodes)==(82,50,499,3912,5000)
    TARGET.write_text(json.dumps(dict(clips=clips,tasks=tasks),indent=2)+'\n')

if __name__=='__main__':
    main()
