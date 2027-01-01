"""Run the same CPU test with only the velocity/friction exponential replaced."""
import argparse
import importlib.util
import tempfile
from pathlib import Path

import reference as ref


def run(source, results, groups):
    spec = importlib.util.spec_from_file_location('portable_exp',ref.HERE.parent/'ws/friction.py')
    friction = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(friction)
    env, hashes = ref.checked(source)
    plan, _ = ref.cases(source,hashes)
    with tempfile.TemporaryDirectory(prefix='finger-check-') as tmp:
        root=Path(tmp)
        common=friction.CommonDecay(friction.build(ref.HERE.parents[1]/'mj315',root))
        drops=ref.prepare(source,env,root,plan)
        env.np=common
        ref.simulate(source,env,plan,{},drops,results,'T',groups,count=1)
        print(common.calls,'friction steps')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('results',type=Path)
    cli.add_argument('groups',nargs='*')
    args=cli.parse_args()
    run(args.source.resolve(),args.results,args.groups)
