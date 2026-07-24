// Fixed-volume vessel flash: given total fluid mass M [kg], total internal
// energy U [J] and vessel volume V [m3], find temperature, pressure and
// phase split.
//
// Because PR EOS gives pressure explicitly from (T, molar volume), a
// single-phase state (compressed/subcooled liquid, superheated vapour, or
// supercritical fluid) is obtained analytically -- no root finding needed.
// A two-phase state additionally needs the liquid/vapour PR-EOS roots at
// (T, Psat(T)) so the two coexisting molar volumes are known; the vapour
// mole (= mass, for a pure fluid) fraction then follows from the lever
// rule on volume. Because (dU/dT)_V = Cv > 0 always, the mixture molar
// energy is a monotonic function of T, so the outer solve for T is a
// simple, robust bisection.

import { R_GAS, type Fluid } from './fluidDb';
import { prParams, aOfT, molarEnthalpyReal, type PrParams } from './pr-eos';
import { satPressure } from './saturation';
import { twoPhasePoints, type PhasePoint } from './properties';

export interface FlashResult {
  T: number; // K
  P: number; // Pa
  twoPhase: boolean;
  vapourMassFrac: number; // 0..1 (== mole frac for pure fluid); 1 if single-phase vapour/SC
  liquidVolFrac: number; // fraction of vessel volume occupied by liquid, 0 if none
  rhoLiquid: number | null; // kg/m3
  rhoVapour: number; // kg/m3 (or bulk density if single dense phase)
  isSupercritical: boolean;
}

function singlePhaseAt(T: number, vbar: number, fluid: Fluid, p: PrParams) {
  const a = aOfT(T, fluid, p);
  const b = p.b;
  const P = (R_GAS * T) / (vbar - b) - a / (vbar * vbar + 2 * b * vbar - b * b);
  const Z = (P * vbar) / (R_GAS * T);
  const h = molarEnthalpyReal(T, P, Z, fluid, p);
  const u = h - P * vbar;
  return { P, Z, u };
}

function moleFromMass(M_kg: number, fluid: Fluid): number {
  return (M_kg * 1000) / fluid.MW;
}

export function flashMV(
  M_kg: number,
  U_J: number,
  V_m3: number,
  fluid: Fluid,
  Thint?: number,
): FlashResult {
  const p = prParams(fluid);
  const n = moleFromMass(M_kg, fluid);
  const vbar = V_m3 / n; // m3/mol
  const ubar = U_J / n; // J/mol

  const TloFull = Math.max(80, 0.3 * fluid.Tc);
  const ThiFull = 8 * fluid.Tc;
  let Tlo = TloFull;
  let Thi = ThiFull;

  function residual(T: number): {
    res: number;
    P: number;
    twoPhase: boolean;
    y: number;
    liquid: PhasePoint | null;
    vapour: PhasePoint | null;
  } {
    if (T < fluid.Tc) {
      const Psat = satPressure(T, fluid);
      const { liquid, vapour } = twoPhasePoints(T, Psat, fluid, p);
      if (vbar <= liquid.v) {
        const sp = singlePhaseAt(T, vbar, fluid, p);
        return { res: sp.u - ubar, P: sp.P, twoPhase: false, y: 0, liquid: null, vapour: null };
      }
      if (vbar >= vapour.v) {
        const sp = singlePhaseAt(T, vbar, fluid, p);
        return { res: sp.u - ubar, P: sp.P, twoPhase: false, y: 1, liquid: null, vapour: null };
      }
      const y = (vbar - liquid.v) / (vapour.v - liquid.v);
      const uMix = (1 - y) * liquid.u + y * vapour.u;
      return { res: uMix - ubar, P: Psat, twoPhase: true, y, liquid, vapour };
    } else {
      const sp = singlePhaseAt(T, vbar, fluid, p);
      return { res: sp.u - ubar, P: sp.P, twoPhase: false, y: 1, liquid: null, vapour: null };
    }
  }

  if (Thint !== undefined) {
    Tlo = Math.max(TloFull, Thint - 40);
    Thi = Math.min(ThiFull, Thint + 40);
    if (residual(Tlo).res > 0 || residual(Thi).res < 0) {
      Tlo = TloFull;
      Thi = ThiFull;
    }
  }

  let lo = Tlo;
  let hi = Thi;
  let mid = 0.5 * (lo + hi);
  let state = residual(mid);
  const iters = Thint !== undefined ? 30 : 60;
  for (let i = 0; i < iters; i++) {
    mid = 0.5 * (lo + hi);
    state = residual(mid);
    if (state.res > 0) hi = mid;
    else lo = mid;
  }
  const T = mid;
  const MW_kg = fluid.MW / 1000;

  if (state.twoPhase && state.liquid && state.vapour) {
    const nLiquid = (1 - state.y) * n;
    const liquidVol = nLiquid * state.liquid.v;
    return {
      T,
      P: state.P,
      twoPhase: true,
      vapourMassFrac: state.y,
      liquidVolFrac: Math.min(1, Math.max(0, liquidVol / V_m3)),
      rhoLiquid: MW_kg / state.liquid.v,
      rhoVapour: MW_kg / state.vapour.v,
      isSupercritical: false,
    };
  }

  const bulkRho = M_kg / V_m3;
  return {
    T,
    P: state.P,
    twoPhase: false,
    vapourMassFrac: state.y,
    liquidVolFrac: state.y === 0 ? 1 : 0,
    rhoLiquid: state.y === 0 ? bulkRho : null,
    rhoVapour: bulkRho,
    isSupercritical: T >= fluid.Tc && state.P >= fluid.Pc,
  };
}

// Convenience: internal energy [J] of a given mass at (T,P) single vapour
// phase, used to set initial conditions and to compute exit-stream
// enthalpy for the mass leaving through the PSV.
export function vapourSpecificEnthalpy(T: number, P: number, fluid: Fluid): number {
  const p = prParams(fluid);
  const { vapour } = twoPhasePoints(T, P, fluid, p);
  return (vapour.h * 1000) / fluid.MW; // J/kg
}

// Required relieving rate [kg/s] to hold dP/dt = 0 in the vessel, given
// the current heat input rate and the specific enthalpy of the exiting
// stream. This is derived directly from the mass/energy balance used by
// the simulation (dM/dt = -W, dU/dt = Q - W*h_out) and the flash's
// pressure response to M and U, evaluated at fixed V:
//
//   dP/dt = (dP/dM)|_U * dM/dt + (dP/dU)|_M * dU/dt
//         = -(dP/dM)*W + (dP/dU)*(Q - W*h_out)
//
// Setting dP/dt = 0 and solving for W gives the true, valve-independent
// required relieving rate -- unlike inverting the API 520 orifice
// equation at a valve's own simulated flow (which is circular, since
// that flow is itself Kd*A*P*G and always inverts back to the same A).
// Valid uniformly across two-phase, liquid-full and supercritical states
// since it only relies on the same PR-EOS flash used throughout.
export function requiredReliefRate(
  M_kg: number,
  U_J: number,
  V_m3: number,
  Q_W: number,
  h_out_J_per_kg: number,
  fluid: Fluid,
): number {
  const dM = Math.max(1e-6, M_kg * 1e-5);
  const dU = Math.max(1, Math.abs(U_J) * 1e-6);
  const dPdM = (flashMV(M_kg + dM, U_J, V_m3, fluid).P - flashMV(M_kg - dM, U_J, V_m3, fluid).P) / (2 * dM);
  const dPdU = (flashMV(M_kg, U_J + dU, V_m3, fluid).P - flashMV(M_kg, U_J - dU, V_m3, fluid).P) / (2 * dU);
  const denom = dPdM + h_out_J_per_kg * dPdU;
  if (Math.abs(denom) < 1e-9) return 0;
  return Math.max(0, (Q_W * dPdU) / denom);
}
