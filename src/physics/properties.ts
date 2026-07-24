// Thermodynamic property helpers built on the PR EOS: molar volume and
// molar internal energy for a given (T, P, Z-root), kept internally
// consistent (U = H - Pv, with H = H_ideal(T) + H_departure(T,P,Z)).

import type { Fluid } from './fluidDb';
import { prParams, solveZ, molarVolume, molarEnthalpyReal, type PrParams } from './pr-eos';

export interface PhasePoint {
  Z: number;
  v: number; // m3/mol
  u: number; // J/mol (internal energy, ideal-gas-at-298.15K reference)
  h: number; // J/mol
}

export function phasePoint(T: number, P: number, Z: number, fluid: Fluid, p: PrParams): PhasePoint {
  const v = molarVolume(Z, T, P);
  const h = molarEnthalpyReal(T, P, Z, fluid, p);
  const u = h - P * v;
  return { Z, v, u, h };
}

export interface TwoPhasePoints {
  liquid: PhasePoint;
  vapour: PhasePoint;
  singlePhase: boolean;
}

// At given T and P (normally P = Psat(T) on the boundary, or any P above
// Tc/Pc for a single supercritical root) return both PR-EOS roots.
export function twoPhasePoints(T: number, P: number, fluid: Fluid, p?: PrParams): TwoPhasePoints {
  const params = p ?? prParams(fluid);
  const { Zliq, Zvap, singlePhaseRoot } = solveZ(T, P, fluid, params);
  return {
    liquid: phasePoint(T, P, Zliq, fluid, params),
    vapour: phasePoint(T, P, Zvap, fluid, params),
    singlePhase: singlePhaseRoot,
  };
}
