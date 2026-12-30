// Original vector drawings. The lock is an unrevealed move, never a throw.
const shapes=[
  ['M34 81C24 74 17 65 15 54L14 44C12 36 18 31 24 35L24 30C24 21 34 19 38 26C39 16 52 16 53 25C57 17 67 20 67 29C74 23 82 28 81 36L80 59Q80 70 68 80L68 87H34Z',
   'M24 35L25 44M38 26L39 39M53 25L54 40M67 29V43M16 48Q19 41 29 46L46 46Q57 46 54 54Q52 59 42 59L34 59M41 59Q46 65 44 70M54 49Q62 53 67 46Q74 52 80 46'],
  ['M34 81L14 53C8 43 16 38 23 45L32 54L24 23C22 14 32 12 35 20L43 43L40 11C39 2 51 1 52 11L55 41L58 16C59 7 70 8 70 17L67 45L75 31C79 23 88 28 85 36L78 63Q76 72 68 80L68 87H34Z',
   'M32 54Q47 54 50 68M45 52Q56 47 68 50M31 31L35 30M46 24H50M62 27L66 28'],
  ['M34 81Q25 72 19 56C15 47 20 41 29 45L37 50L23 17C19 7 31 3 35 13L50 41L62 9C66 -1 78 4 75 14L65 44C68 36 78 39 78 48C86 45 89 54 84 62L77 72L68 80V87H34Z',
   'M25 45L35 52L50 49Q59 48 57 56Q56 60 43 63Q48 67 47 72M65 44L60 53Q58 61 68 60L78 48M68 60Q69 67 77 64L84 57']
];
const cuff='M32 80L68 80Q72 80 72 84L72 90Q72 94 68 94L32 94Q28 94 28 90L28 84Q28 80 32 80Z';
export function hand(n){
  const [outline,detail]=shapes[n];
  return `<svg class="rp-hand" aria-hidden="true" viewBox="0 0 100 100">
    <path fill="currentColor" d="${outline}"/>
    <path d="${detail}" stroke-width="2.8"/>
    <path fill="currentColor" d="${cuff}"/>
    <path d="M36 85V90M42 85V90M48 85V90M54 85V90M60 85V90M66 85V90" stroke-width="2.5" opacity=".55"/>
  </svg>`;
}
export const lock=`<svg class="rp-lock" aria-hidden="true" viewBox="0 0 60 60">
  <rect x="12" y="26" width="36" height="28" rx="6" fill="currentColor" stroke="none"/>
  <path d="M19 29V19a11 11 0 0 1 22 0v10" stroke-width="5"/>
  <path d="M30 39V44" stroke="#18211e" stroke-width="4"/>
  <circle cx="30" cy="38" r="3.4" fill="#18211e" stroke="none"/>
</svg>`;
export const unknown=`<svg class="rp-unknown" aria-hidden="true" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="42" stroke-dasharray="1 6" stroke-width="2.8" opacity=".7"/>
  <path d="M37 40C36 19 70 23 62 43C59 50 50 49 50 57" stroke-width="7"/>
  <circle cx="50" cy="70" r="4" fill="currentColor" stroke="none"/>
</svg>`;
