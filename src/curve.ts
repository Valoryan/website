// Saturating response 1 - e^(-ks) on a 600 x 420 chart. The marginal return relative to the
// first dollar is its slope over its slope at zero, which is e^(-ks).
const k = 0.03;
const x = (spend: number) => spend * 6;
const y = (spend: number) => Number((420 - 370 * (1 - Math.exp(-k * spend))).toFixed(1));
const points = (to: number) => Array.from({ length: to + 1 }, (_, s) => `${x(s)} ${y(s)}`).join('L');

export const curve = (spend: number) => ({
  x: x(spend),
  y: y(spend),
  line: `M${points(100)}`,
  area: `M${points(spend)}L${x(spend)} 420L0 420Z`,
  marginal: Math.round(100 * Math.exp(-k * spend)),
});
