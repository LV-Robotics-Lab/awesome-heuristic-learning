"""Generate the numerical evidence record from original Cycles and JS outputs."""
import csv, json
from pathlib import Path
from statistics import mean
from pin import BUDGETS, DST, REV
from reference import REV as DATA_REV, REPO
folder=Path('render-qa')
def get(name):
    return json.loads((folder/name).read_bytes())
manifest=json.loads((DST/'manifest.json').read_bytes())
rows=list(csv.DictReader((DST/'psnr.csv').read_text().splitlines()))
assert len(rows)==100
fields=[]
for id in BUDGETS:
    official=get(id+'.json')
    js=get(id+'-browser.json')
    local=get(id+'-scores.json')
    assert js['vertices']==official['vertices'] and js['triangles']==official['triangles']
    assert js['xyz'] and js['faces'] and js['pointMax']<1e-9
    assert official['numpy']=='1.26.4' and official['bpy']=='4.3.0'
    assert local['count'] in (1,100) and local['maxAbsDelta']<.01
    assert local['view13'] is not None
    item={
        'budget':id,'bytes':manifest['files'][id+'.py']['bytes'],
        'vertices':js['vertices'],'triangles':js['triangles'],
        'upstreamMeanRgbDb':round(mean(float(r[id]) for r in rows),8),
        'upstreamView13RgbDb':float(rows[13][id]),
        'localView13RgbDb':round(local['view13'][0],8),
        'localView13ForegroundDb':round(local['view13'][1],8),
        'cyclesValidationViews':local['count'],
        'maxAbsPerViewRgbDeltaDb':round(local['maxAbsDelta'],9),
        'pointCount':len(official['queries']),'maxAbsPointError':js['pointMax'],
        'verticesF32Match':js['xyz'],'facesU32MatchByAxis':js['faces'],
        'baseRgbF32Match':js['rgb'],'directionF32Match':js['d'],
        'vertexDigest':official['xyzF32'],'indexDigestByAxis':official['faceU32']
    }
    if 'coeffInt8' in official:item['decodedIntegerDigest']=official['coeffInt8']
    if 'vsPreviewChanged' in official:
        item['changedPixelsVsUpstreamView13Preview']=official['vsPreviewChanged']
        item['meanAbsChannelErrorOf255']=official['vsPreviewMAD']
    if local['count']==100:
        item['localMeanRgbDb']=round(local['rgb'],8)
        item['localMeanForegroundDb']=round(local['foreground'],8)
    for key,flag in [('c','rgb'),('d','d')]:
        if not js[flag]:
            assert js[key+'Array']['max']<=1e-6
            item[key+'Difference']=js[key+'Array']
    fields.append(item)
out={'revision':REV,'numpy':'1.26.4','bpy':'4.3.0','cyclesSamples':8,'size':[800,800],
    'reference':'https://github.com/'+REPO+'/tree/'+DATA_REV,
    'checkedPoseCount':sum(r['cyclesValidationViews'] for r in fields),
    'trace':get('trace.log'),'fields':fields}
Path(__file__).with_name('results.json').write_text(json.dumps(out,indent=2)+'\n')
print('checked',out['checkedPoseCount'],'views and',out['trace']['cases'],'point queries')
