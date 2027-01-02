"""Run the same CPU test with only the velocity/friction exponential replaced."""
import argparse
import importlib.util
import tempfile
from pathlib import Path

import reference as ref


def run(source, results, groups, full=False, splits='TADEBC'):
    spec = importlib.util.spec_from_file_location('portable_exp',ref.HERE.parent/'ws/friction.py')
    friction = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(friction)
    env, hashes = ref.checked(source)
    plan, _ = ref.cases(source,hashes)
    if not splits or len(set(splits)) != len(splits) or set(splits) - set(ref.SPLITS):
        raise ValueError('Provide a nonempty subsequence of TADEBC without duplicates')
    if set(groups) - plan['groups'].keys():
        raise ValueError('Unknown group(s)')
    with tempfile.TemporaryDirectory(prefix='finger-check-') as tmp:
        root=Path(tmp)
        common=friction.CommonDecay(friction.build(ref.HERE.parents[1]/'mj315',root))
        drops=ref.prepare(source,env,root,plan)
        env.np=common
        ref.simulate(source,env,plan,{},drops,results,splits if full else 'T',groups,
                     count=ref.SIZE if full else 1)
        print(common.calls,'friction steps')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source',type=Path)
    cli.add_argument('results',type=Path)
    cli.add_argument('groups',nargs='*')
    cli.add_argument('--full',action='store_true',help='All releases instead of the first T release')
    cli.add_argument('--splits',default='TADEBC',help='Release blocks for a full run')
    args=cli.parse_args()
    if not args.full and args.splits!='TADEBC':
        cli.error('--splits requires --full')
    run(args.source.resolve(),args.results,args.groups,args.full,args.splits)
