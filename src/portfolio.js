export const ASSETS = [
  { n: "Sunflower", r: "Tech growth", m: .12, s: .24, c: "#d6b04f" },
  { n: "Tulip", r: "Emerging markets", m: .10, s: .22, c: "#cf8498" },
  { n: "Lavender", r: "Global equities", m: .08, s: .15, c: "#8d86b5" },
  { n: "Reed", r: "Property", m: .06, s: .13, c: "#a89a6c" },
  { n: "Olive", r: "Gold", m: .05, s: .15, c: "#7e9a63" },
  { n: "Fern", r: "Bonds", m: .035, s: .05, c: "#5f9380" }
];

export const RISK_FREE_RATE = .02;

export const BASE_CORRELATION = [
  [1,.7,.85,.6,.05,0],
  [.7,1,.75,.55,.15,.05],
  [.85,.75,1,.7,.05,.1],
  [.6,.55,.7,1,.1,.25],
  [.05,.15,.05,.1,1,.2],
  [0,.05,.1,.25,.2,1]
];

export function adjustedCorrelation(dial = 0) {
  return BASE_CORRELATION.map((row, i) => row.map((value, j) => {
    if (i === j) return 1;
    if (dial < 0) return value * (1 + dial);
    return value * (1 - dial) + dial * .95;
  }));
}

export function covarianceMatrix(dial = 0) {
  const correlation = adjustedCorrelation(dial);
  return correlation.map((row, i) => row.map((value, j) =>
    value * ASSETS[i].s * ASSETS[j].s + (i === j ? 1e-5 : 0)
 ));
}

export function projectedWeights(weights) {
  const sorted = [...weights].sort((a, b) => b - a);
  let cumulative = 0;
  let threshold = 0;
  for (let i = 0; i < sorted.length; i++) {
    cumulative += sorted[i];
    const candidate = (cumulative - 1) / (i + 1);
    if (sorted[i] > candidate) threshold = candidate;
  }
  return weights.map(value => Math.max(value - threshold, 0));
}

export function marginalVector(weights, covariance) {
  return covariance.map(row => row.reduce((sum, value, j) => sum + value * weights[j], 0));
}

export function portfolioStats(weights, covariance = covarianceMatrix()) {
  const marginal = marginalVector(weights, covariance);
  let variance = 0;
  let returnValue = 0;

  for (let i = 0; i < ASSETS.length; i++) {
    variance += weights[i] * marginal[i];
    returnValue += weights[i] * ASSETS[i].m;
  }

  const risk = Math.sqrt(Math.max(variance, 0));
  return { risk, returnValue, marginal };
}

export function buildEfficientFrontier(dial = 0) {
  const covariance = covarianceMatrix(dial);
  let weights = ASSETS.map(() => 1 / ASSETS.length);
  const trace = covariance.reduce((sum, row, i) => sum + row[i], 0);
  const frontier = [];

  for (let k = 0; k < 48; k++) {
    const lambda = 300 * Math.pow(.02 / 300, k / 47);
    const step = 1 / (2 * lambda * trace + .5);

    for (let iteration = 0; iteration < 400; iteration++) {
      const marginal = marginalVector(weights, covariance);
      weights = projectedWeights(weights.map((weight, i) =>
        weight + step * (ASSETS[i].m - 2 * lambda * marginal[i])
      ));
    }

    const stats = portfolioStats(weights, covariance);
    frontier.push({ risk: stats.risk, returnValue: stats.returnValue, weights: [...weights] });
  }

  frontier.sort((a, b) => a.risk - b.risk);
  const minimumRisk = frontier[0];
  const maxSharpe = frontier.reduce((best, point) =>
    (point.returnValue - RISK_FREE_RATE) / point.risk > (best.returnValue - RISK_FREE_RATE) / best.risk
      ? point
      : best
  );

  const randomPortfolios = generateRandomPortfolios(600, covariance);
  return { covariance, frontier, minimumRisk, maxSharpe, randomPortfolios };
}

export function generateRandomPortfolios(count = 600, covariance = covarianceMatrix()) {
  return Array.from({ length: count }, () => {
    const weights = ASSETS.map(() => -Math.log(Math.random()));
    const sum = weights.reduce((total, weight) => total + weight, 0);
    const normalized = weights.map(weight => weight / sum);
    const stats = portfolioStats(normalized, covariance);
    return { weights: normalized, risk: stats.risk, returnValue: stats.returnValue };
  });
}

export function frontierReturn(frontier, risk) {
  if (risk <= frontier[0].risk) return frontier[0].returnValue;
  for (let i = 1; i < frontier.length; i++) {
    if (risk <= frontier[i].risk) {
      const left = frontier[i - 1];
      const right = frontier[i];
      const proportion = (risk - left.risk) / (right.risk - left.risk || 1);
      return left.returnValue + proportion * (right.returnValue - left.returnValue);
    }
  }
  return frontier[frontier.length - 1].returnValue;
}
