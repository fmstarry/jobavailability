// PSV vapour/gas relief mass flow, following the compressible-flow basis
// of API 520 Part I. Rather than using API 520's tabulated dimensionless
// coefficient C(k), the equivalent isentropic-nozzle mass-flux equation is
// evaluated directly so that k = Cp/Cv and Z can be taken from the real
// (PR EOS) gas state at the valve inlet -- important near/above the
// critical point where ideal-gas k is a poor approximation.
//
// Choked (critical) flow:
//   mdot = Kd * Kb * Kc * A * P1 * sqrt( k*M / (Z*R*T1) * (2/(k+1))^((k+1)/(k-1)) )
// Subsonic flow (back pressure ratio r = P2/P1 above critical ratio rc):
//   mdot = Kd * Kc * A * sqrt( 2*rho1*P1 * k/(k-1) * (r^(2/k) - r^((k+1)/k)) )

import { R_GAS, type Fluid } from './fluidDb';
import { prParams, solveZ, molarVolume, realCpCv } from './pr-eos';

// Worley KS-PR-DEG-0140 Section 5.4.2.2/5.3: valve type governs how
// sensitive the valve is to backpressure. For the conventional-valve
// stability check "Overpressure + Blowdown >= Backpressure + Total Inlet
// Pressure Drop", bellows/pilot valves use the backpressure term
// multiplied by ~0.1 since the bellows/pilot largely isolate the disk
// from backpressure.
export type ValveType = 'conventional' | 'balancedBellows' | 'pilotOperated';

export function backPressureStabilityFactor(type: ValveType): number {
  return type === 'conventional' ? 1.0 : 0.1;
}

export interface ReliefValveConfig {
  orificeArea: number; // m^2
  Kd: number; // discharge coefficient (0.975 typical certified vapour Kd)
  Kc: number; // combination correction (1.0 if no rupture disk)
  setPressure: number; // Pa, gauge
  overpressureFrac: number; // e.g. 0.10 for 10% accumulation
  blowdownFrac: number; // e.g. 0.07 for 7% blowdown (reseat pressure)
  atmPressure: number; // Pa, for gauge<->absolute conversion
  valveType: ValveType;
}

export const API526_ORIFICES: { letter: string; area_mm2: number }[] = [
  { letter: 'D', area_mm2: 71 },
  { letter: 'E', area_mm2: 126 },
  { letter: 'F', area_mm2: 198 },
  { letter: 'G', area_mm2: 325 },
  { letter: 'H', area_mm2: 506 },
  { letter: 'J', area_mm2: 830 },
  { letter: 'K', area_mm2: 1186 },
  { letter: 'L', area_mm2: 1841 },
  { letter: 'M', area_mm2: 2323 },
  { letter: 'N', area_mm2: 2800 },
  { letter: 'P', area_mm2: 4116 },
  { letter: 'Q', area_mm2: 7129 },
  { letter: 'R', area_mm2: 10323 },
  { letter: 'T', area_mm2: 16774 },
];

export interface GasStateAtValve {
  T: number; // K
  P: number; // Pa (absolute)
  k: number; // Cp/Cv
  Z: number;
  rho: number; // kg/m3
}

export function gasStateAtValve(T: number, P: number, fluid: Fluid): GasStateAtValve {
  const p = prParams(fluid);
  const { Zvap } = solveZ(T, P, fluid, p);
  const v = molarVolume(Zvap, T, P);
  const { Cp, Cv } = realCpCv(T, v, P, Zvap, fluid, p);
  const rho = fluid.MW / 1000 / v;
  return { T, P, k: Cp / Cv, Z: Zvap, rho };
}

export interface ReliefFlowResult {
  mdot: number; // kg/s
  choked: boolean;
  criticalRatio: number;
  backPressureRatio: number;
}

export function reliefMassFlow(
  state: GasStateAtValve,
  P2: number, // Pa absolute, pressure downstream of the valve (built-up + superimposed backpressure)
  fluid: Fluid,
  valve: ReliefValveConfig,
): ReliefFlowResult {
  const { T, P, k, Z } = state;
  const rc = Math.pow(2 / (k + 1), k / (k - 1));
  const r = Math.min(1, P2 / P);
  const MW_kg = fluid.MW / 1000;

  if (r <= rc) {
    const mdot =
      valve.Kd *
      valve.Kc *
      valve.orificeArea *
      P *
      Math.sqrt(((k * MW_kg) / (Z * R_GAS * T)) * Math.pow(2 / (k + 1), (k + 1) / (k - 1)));
    return { mdot, choked: true, criticalRatio: rc, backPressureRatio: r };
  }

  const mdot =
    valve.Kd *
    valve.Kc *
    valve.orificeArea *
    Math.sqrt(
      2 * state.rho * P * (k / (k - 1)) * (Math.pow(r, 2 / k) - Math.pow(r, (k + 1) / k)),
    );
  return { mdot: Math.max(0, mdot), choked: false, criticalRatio: rc, backPressureRatio: r };
}

// Required orifice area [m^2] for a target relieving mass flow, used by
// the sizing summary panel (choked-flow basis, evaluated at relieving
// conditions).
export function requiredOrificeArea(
  state: GasStateAtValve,
  mdotRequired: number,
  fluid: Fluid,
  Kd: number,
  Kc: number,
): number {
  const { T, P, k, Z } = state;
  const MW_kg = fluid.MW / 1000;
  const G = Math.sqrt(((k * MW_kg) / (Z * R_GAS * T)) * Math.pow(2 / (k + 1), (k + 1) / (k - 1)));
  return mdotRequired / (Kd * Kc * P * G);
}

// Rated capacity of the selected orifice at 10% overpressure, evaluated
// at the vessel state (T) coincident with that pressure. Per Worley
// KS-PR-DEG-0140 Section 5.4.2.2 item 1, the 3% inlet-loss rule is to be
// checked against the *rated* capacity of the selected PRV at 10%
// overpressure -- a fixed reference point independent of the case's
// actual accumulation/overpressure -- not the transient simulated flow.
export function ratedCapacityAt10PctOverpressure(
  T: number,
  setPressureGauge_Pa: number,
  atmPressure: number,
  fluid: Fluid,
  valve: ReliefValveConfig,
): { mdot: number; state: GasStateAtValve } {
  const P = setPressureGauge_Pa * 1.1 + atmPressure;
  const state = gasStateAtValve(T, P, fluid);
  const { mdot } = reliefMassFlow(state, atmPressure, fluid, valve);
  return { mdot, state };
}

export function nextStandardOrifice(requiredArea_m2: number): { letter: string; area_mm2: number } | null {
  const requiredArea_mm2 = requiredArea_m2 * 1e6;
  const fit = API526_ORIFICES.find((o) => o.area_mm2 >= requiredArea_mm2);
  return fit ?? null;
}
