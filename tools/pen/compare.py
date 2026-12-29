"""Compare the browser build's paired pen results with independent CPU scores."""
import csv
from decimal import Decimal
from pathlib import Path

HERE = Path(__file__).parent


def records(name, *fields):
    with (HERE / (name + '.csv')).open() as stream:
        rows = list(csv.DictReader(stream))
    index = {tuple(r[k] for k in fields): r for r in rows}
    assert len(index) == len(rows)
    return index


def check(label, pairs, count):
    errors = []
    for key, (estimate, passed), (target, flag) in pairs:
        assert flag in ('0', '1') and passed == bool(int(flag)), (label, key, passed, flag)
        errors.append(abs(Decimal(estimate) - Decimal(target)))
    assert len(errors) == count
    print(f'{label}: {count}/{count} pass flags, {errors.count(0)} equal rounded turns, '
          f'max difference {max(errors):.2f}')


def paired(name, cpu, count):
    browser = records(name, 'seed')
    native = records(cpu, 'seed')
    assert browser.keys() == native.keys()
    assert all(v['fixed_tick'] == native[k]['fixed_tick'] == '13' for k, v in browser.items())
    for kind in ('observed', 'fixed'):
        check(f'{name} {kind}', (
            (k, (v[kind + '_turns'], v[kind + '_outcome'] == 'Pass'),
             (native[k][kind + '_turns'], native[k][kind + '_pass']))
            for k, v in browser.items()), count)


def main():
    grid = records('phase-grid', 'seed', 'tick')
    native = records('native-grid', 'seed', 'tick')
    assert grid.keys() == native.keys() == {
        (str(seed), str(tick)) for seed in range(845230, 845358) for tick in range(48)}
    check('phase grid', (
        (k, (v['effective_turns'], v['outcome'] == 'Pass'),
         (native[k]['turns'], native[k]['pass'])) for k, v in grid.items()), 6144)
    paired('selection', 'native', 128)
    paired('validation', 'native-validation', 1024)
    runs = records('grips', 'seed', 'grip')
    for variant in ('wide', 'adjusted'):
        check(variant, (
            (k, (v['turns'], v['pass'] == '1'), (v['native_turns'], v['native_pass']))
            for k, v in runs.items() if v['grip'] == variant), 128)


if __name__ == '__main__':
    main()
