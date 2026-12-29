// Gymnasium uses the native math library. JS engines can differ by 1 ulp,
// which changes CartPole's actions near the decision boundary. Reduce the
// angle to [-π/4,π/4], evaluate the sine or cosine series with 128 fractional
// bits, then round to binary64. Only used for angles in the simulated domain.
const shift = 128n;
const scale = 1n << shift;
const halfPi = 0x1921fb54442d18469898cc51701b839a2n;
const unit = 2**-128;

function evaluate(x, offset){
  const quadrant = Math.round(x * 2 / Math.PI);
  const k = (quadrant + offset) & 3;
  const reduced = BigInt(Math.round(x / unit)) - BigInt(quadrant) * halfPi;
  const square = (reduced * reduced) >> shift;
  let term = k & 1 ? scale : reduced;
  let sum = term;
  for(let j = k & 1 ? 1n : 2n; term !== 0n; j += 2n) {
    term = -((term * square) >> shift) / (j * (j+1n));
    sum += term;
  }
  return Number(k >= 2 ? -sum : sum) * unit;
}
export const sin = x => evaluate(x, 0);
export const cos = x => evaluate(x, 1);
