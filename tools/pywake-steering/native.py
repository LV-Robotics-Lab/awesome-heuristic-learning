"""Use with the pinned upstream checkout on PYTHONPATH. No results are shipped to the demo."""
from pathlib import Path
import argparse
import json
import numpy as np
from wake_hl import env as E
from wake_hl.policies.v20_restart import Policy
from wake_hl.policies.v00_greedy import Policy as Vane
from wake_hl.aep import annual_scenario
from importlib.metadata import version

CASES = {**{str(i): i for i in (*range(8), *range(7000,7192))},
         "lillgrund": 3, "hornsrev1": 4}
SITE = Path(__file__).resolve().parents[2] / 'docs/lab/pywake-steering'


def scenario(name):
    if name.isdecimal():
        return E.make_scenario(CASES[name])
    return annual_scenario(name, CASES[name], 192)


def unbox(x):
    return x.tolist()


def measure(sc, policy):
    env = E.WakeEnv(sc, sensors="turbine")
    obs, hist = env.reset(), []
    for t in range(len(sc.ws)):
        action = policy(obs, t)
        obs, mw, done, info = env.step(action)
        hist.append(dict(action=action, yaw=info['yaw'], heading=env.heading,
                         power=obs['power'], mw=mw, vane=obs['vanes'],
                         wd=float(getattr(policy, 'wd', 0)), ws=float(getattr(policy, 'ws', 0))))
    assert done
    return hist, sum(h['mw'] for h in hist)/6


def main():
    args = argparse.ArgumentParser()
    args.add_argument("directory",type=Path)
    args.add_argument("--all",action="store_true",help="Include all 192 holdout3 scenarios.")
    args.add_argument("--export-sites", action='store_true')
    a = args.parse_args()
    a.directory.mkdir(parents=True, exist_ok=True)
    print(version('py-wake'), version('numpy'))
    if a.export_sites:
        # Only farm coordinates, weather and sensor inputs from the upstream generator.
        from py_wake.examples.data.dtu10mw import DTU10MW
        turbine=DTU10MW()
        x=turbine.powerCtFunction.ws_tab
        (SITE/'dtu.json').write_text(json.dumps([x,turbine.power(x)/1e6,turbine.ct(x)],default=unbox)+'\n')
        sites = {key: vars(scenario(key)) for key in CASES if not key.isdecimal()}
        (SITE/'sites.json').write_text(json.dumps(sites,default=unbox,separators=(',',':'))+'\n')
    for k,seed in CASES.items():
        if seed>=7008 and not a.all:
            continue
        f = a.directory/(k+'.json')
        if f.exists():
            continue
        sc = scenario(k)
        a1,m1 = measure(sc,Policy())
        a0,m0 = measure(sc,Vane())
        out = dict(seed=seed,case=k,family=sc.family,n=len(sc.pos),mwh=m1,baseline=m0,
                   gain=(m1/m0-1)*100 if m0 else None, steps=a1, greedy=a0)
        f.write_text(json.dumps(out,default=unbox,separators=(',',':'),allow_nan=False))
        print(k,sc.family,len(sc.pos),round(m1,4),round(m0,4),round(out['gain'],4),flush=True)


if __name__ == '__main__':
    main()
