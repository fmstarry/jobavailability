// Peng-Robinson (1976) cubic equation of state.
//
// P = RT/(V-b) - a(T) / (V^2 + 2bV - b^2)
//
// Used here for real-gas density, compressibility factor and departure
// functions (enthalpy, entropy, Cv, Cp) so that the vessel energy balance
// captures non-ideal behaviour near and above the critical point, which is
// central to modelling "supercritical" relief.
//
// Departure-function forms follow Sandler, "Chemical, Biochemical and
// Engineering Thermodynamics".

import { R_GAS, type Fluid } from './fluidDb';

export interface PrParams {
  ac: number; // a at Tc
  b: number;
  kappa: number;
}

export function prParams(fluid: Fluid): PrParams {
  const { Tc, Pc, omega } = fluid;
  const ac = (0.45724 * R_GAS * R_GAS * Tc * Tc) / Pc;
  const b = (0.0778 * R_GAS * Tc) / Pc;
  const kappa =
    omega <= 0.491
      ? 0.37464 + 1.54226 * omega - 0.26992 * omega * omega
      : 0.379642 + 1.48503 * omega - 0.164423 * omega * omega + 0.016666 * omega ** 3;
  return { ac, b, kappa };
}

export function aOfT(T: number, fluid: Fluid, p: PrParams): number {
  const Tr = T / fluid.Tc;
  const alpha = (1 + p.kappa * (1 - Math.sqrt(Tr))) ** 2;
  return p.ac * alpha;
}

// Numerical first/second derivative of a(T) via central differences.
export function daDt(T: number, fluid: Fluid, p: PrParams): number {
  const h = Math.max(1e-3, T * 1e-5);
  return (aOfT(T + h, fluid, p) - aOfT(T - h, fluid, p)) / (2 * h);
}

export function d2aDt2(T: number, fluid: Fluid, p: PrParams): number {
  const h = Math.max(1e-3, T * 1e-4);
  return (aOfT(T + h, fluid, p) - 2 * aOfT(T, fluid, p) + aOfT(T - h, fluid, p)) / (h * h);
}

// Real roots of a monic cubic Z^3 + c2 Z^2 + c1 Z + c0 = 0.
function cubicRealRoots(c2: number, c1: number, c0: number): number[] {
  const a = c2,
    b = c1,
    c = c0;
  const Q = (3 * b - a * a) / 9;
  const Rc = (9 * a * b - 27 * c - 2 * a * a * a) / 54;
  const D = Q * Q * Q + Rc * Rc;
  const roots: number[] = [];
  if (D > 0) {
    const sqrtD = Math.sqrt(D);
    const S = Math.cbrt(Rc + sqrtD);
    const T = Math.cbrt(Rc - sqrtD);
    roots.push(S + T - a / 3);
  } else {
    const theta = Math.acos(Math.min(1, Math.max(-1, Rc / Math.sqrt(-(Q * Q * Q)))));
    const sqrtNegQ = Math.sqrt(-Q);
    roots.push(2 * sqrtNegQ * Math.cos(theta / 3) - a / 3);
    roots.push(2 * sqrtNegQ * Math.cos((theta + 2 * Math.PI) / 3) - a / 3);
    roots.push(2 * sqrtNegQ * Math.cos((theta + 4 * Math.PI) / 3) - a / 3);
  }
  return roots;
}

export interface CompressibilityRoots {
  Zvap: number;
  Zliq: number;
  singlePhaseRoot: boolean; // true if only one real physical root exists
}

// Given T [K], P [Pa], returns vapour-like (largest) and liquid-like
// (smallest) compressibility factor roots of the PR cubic.
export function solveZ(T: number, P: number, fluid: Fluid, p: PrParams): CompressibilityRoots {
  const a = aOfT(T, fluid, p);
  const A = (a * P) / (R_GAS * R_GAS * T * T);
  const B = (p.b * P) / (R_GAS * T);

  const c2 = -(1 - B);
  const c1 = A - 3 * B * B - 2 * B;
  const c0 = -(A * B - B * B - B * B * B);

  const roots = cubicRealRoots(c2, c1, c0).filter((z) => z > B * 1.0000001 && z > 0);
  if (roots.length === 0) {
    // Fallback: shouldn't happen for physical inputs, but guard anyway.
    const zIdeal = 1;
    return { Zvap: zIdeal, Zliq: zIdeal, singlePhaseRoot: true };
  }
  const Zvap = Math.max(...roots);
  const Zliq = Math.min(...roots);
  return { Zvap, Zliq, singlePhaseRoot: roots.length === 1 };
}

export function molarVolume(Z: number, T: number, P: number): number {
  return (Z * R_GAS * T) / P;
}

export function densityFromZ(Z: number, T: number, P: number, MW: number): number {
  const v = molarVolume(Z, T, P); // m3/mol
  return MW / 1000 / v; // kg/m3
}

const SQRT2 = Math.SQRT2;

// Departure enthalpy [J/mol] relative to ideal gas at same T,P.
export function departureH(T: number, P: number, Z: number, fluid: Fluid, p: PrParams): number {
  const a = aOfT(T, fluid, p);
  const da = daDt(T, fluid, p);
  const B = (p.b * P) / (R_GAS * T);
  const lnTerm = Math.log((Z + (1 + SQRT2) * B) / (Z + (1 - SQRT2) * B));
  return R_GAS * T * (Z - 1) + ((T * da - a) / (2 * SQRT2 * p.b)) * lnTerm;
}

// Departure entropy [J/mol/K] relative to ideal gas at same T,P.
export function departureS(T: number, P: number, Z: number, fluid: Fluid, p: PrParams): number {
  const da = daDt(T, fluid, p);
  const B = (p.b * P) / (R_GAS * T);
  const lnTerm = Math.log((Z + (1 + SQRT2) * B) / (Z + (1 - SQRT2) * B));
  return R_GAS * Math.log(Z - B) + (da / (2 * SQRT2 * p.b)) * lnTerm;
}

// Ideal-gas molar Cp [J/mol/K].
export function idealCp(T: number, fluid: Fluid): number {
  const { A, B, C, D } = fluid.cp;
  return R_GAS * (A + B * T + C * T * T + D / (T * T));
}

// Ideal-gas molar enthalpy [J/mol] relative to reference Tref (298.15 K).
export function idealH(T: number, fluid: Fluid, Tref = 298.15): number {
  const { A, B, C, D } = fluid.cp;
  const integral =
    A * (T - Tref) +
    (B / 2) * (T * T - Tref * Tref) +
    (C / 3) * (T ** 3 - Tref ** 3) -
    D * (1 / T - 1 / Tref);
  return R_GAS * integral;
}

// Cv departure [J/mol/K] (closed form for PR EOS).
export function departureCv(T: number, P: number, Z: number, fluid: Fluid, p: PrParams): number {
  const d2a = d2aDt2(T, fluid, p);
  const B = (p.b * P) / (R_GAS * T);
  const lnTerm = Math.log((Z + (1 + SQRT2) * B) / (Z + (1 - SQRT2) * B));
  return ((T * d2a) / (2 * SQRT2 * p.b)) * lnTerm;
}

// Real Cp, Cv [J/mol/K] at given T, molar volume V [m3/mol].
export function realCpCv(
  T: number,
  V: number,
  P: number,
  Z: number,
  fluid: Fluid,
  p: PrParams,
): { Cp: number; Cv: number } {
  const a = aOfT(T, fluid, p);
  const da = daDt(T, fluid, p);
  const b = p.b;
  const dPdT_V = R_GAS / (V - b) - da / (V * V + 2 * b * V - b * b);
  const dPdV_T =
    (-R_GAS * T) / (V - b) ** 2 + (a * (2 * V + 2 * b)) / (V * V + 2 * b * V - b * b) ** 2;

  const Cv0 = idealCp(T, fluid) - R_GAS;
  const CvDep = departureCv(T, P, Z, fluid, p);
  const Cv = Math.max(Cv0 + CvDep, 0.3 * R_GAS);
  // Near the critical point (dP/dV)_T -> 0 and Cp diverges; clamp to keep
  // the relief-flow calculation numerically well-behaved. A large clamped
  // k still signals "near-critical, sizing here is approximate" to the UI.
  const CpRaw = Cv - (T * dPdT_V * dPdT_V) / dPdV_T;
  const Cp = Math.min(Math.max(CpRaw, Cv), Cv + 60 * R_GAS);
  return { Cp, Cv };
}

export function molarEnthalpyReal(
  T: number,
  P: number,
  Z: number,
  fluid: Fluid,
  p: PrParams,
): number {
  return idealH(T, fluid) + departureH(T, P, Z, fluid, p);
}
