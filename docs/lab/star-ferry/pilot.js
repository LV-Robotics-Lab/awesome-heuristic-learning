// Independent implementation of the frozen five-row rule. Each generator
// yield is tied to the statement immediately above it, including loop visits.
export const settings = [5, 11, 10, 10, 11, 10, 80, 3];
const lanes = [0, 1, 2, 3, 4, 5, 6];

export function policy(wrap = fn => fn) {
  const neighbors = wrap(function neighbors(x) {
    return [x, x-1, x+1].filter(i => i >= 0 && i < 7);
  });
  const reward = wrap(function reward([star, rocks], x, prize, cost) {
    return x === star ? prize : (rocks >> x) & 1 ? -cost : 0;
  });
  const extend = wrap(function extend(row, next, prize, cost, last) {
    return lanes.map(x => {
      const tail = last ? next[x] : Math.max(...neighbors(x).map(i => next[i]));
      return reward(row, x, prize, cost) + tail;
    });
  });
  const tier = wrap(function tier(rows, x) {
    if ((rows[0][1] >> x) & 1) return 0;
    if (rows.length === 1) return 2;
    return neighbors(x).some(i => !((rows[1][1] >> i) & 1)) ? 2 : 1;
  });
  const best = wrap(function best(options, values) {
    return options.reduce((a,b) => values[a] >= values[b] ? a : b);
  });

  return function* decide(lane, rows) {
    const [depth, a, b, c, d, e, cost, rule] = settings;
    yield {key:'settings', value:settings};
    const prizes = [a,b,c,d,e].slice(0, Math.min(depth, rows.length));
    yield {key:'prizes', value:prizes};
    if (rule !== 3) throw Error('Expected terminal rule 3');
    let v = lanes.map(x => -Math.pow(x - 3, 2));
    yield {key:'terminal', value:v};
    for (let j = prizes.length - 1; j >= 0; --j) {
      v = extend(rows[j], v, prizes[j], cost, j === prizes.length - 1);
      yield {key:'extend', value:v, j};
    }
    const options = neighbors(lane);
    yield {key:'options', value:options};
    const proposal = best(options, v);
    yield {key:'proposal', value:proposal};
    const safety = options.map(x => tier(rows, x));
    yield {key:'safety', value:safety};
    const safe = options.filter((x,i) => safety[i] === Math.max(...safety));
    yield {key:'safe', value:safe};
    const choice = safe.includes(proposal) ? proposal : safe[0];
    yield {key:'choice', value:choice};
    return choice;
  };
}

export const decide = policy();
