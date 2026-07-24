// Corresponding-states vapour-pressure correlation, used only from Tc, Pc
// and omega so every fluid in the database is handled consistently without
// needing per-fluid Antoine constants. Accuracy is typically within a few
// percent for non-polar/mildly-polar fluids -- adequate for conceptual
// relief-system modelling, not a substitute for validated fluid data.

import type { Fluid } from './fluidDb';

// Lee-Kesler / Pitzer vapour-pressure correlation:
// ln(Pr_sat) = f0(Tr) + omega * f1(Tr)
export function satPressure(T: number, fluid: Fluid): number {
  const Tr = Math.min(T / fluid.Tc, 0.9999);
  const f0 = 5.92714 - 6.09648 / Tr - 1.28862 * Math.log(Tr) + 0.169347 * Tr ** 6;
  const f1 = 15.2518 - 15.6875 / Tr - 13.4721 * Math.log(Tr) + 0.43577 * Tr ** 6;
  const lnPr = f0 + fluid.omega * f1;
  return Math.exp(lnPr) * fluid.Pc;
}

// Invert satPressure(T) for T given P via bisection (monotonic over 0<Tr<1).
export function satTemperature(P: number, fluid: Fluid): number {
  let lo = fluid.Tc * 0.3;
  let hi = fluid.Tc * 0.9999;
  for (let i = 0; i < 80; i++) {
    const mid = 0.5 * (lo + hi);
    const p = satPressure(mid, fluid);
    if (p < P) lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

export function isSupercritical(T: number, P: number, fluid: Fluid): boolean {
  return T >= fluid.Tc || P >= fluid.Pc;
}
