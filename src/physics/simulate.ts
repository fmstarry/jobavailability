// Time-integration engine tying together: vessel flash, fire/heat-input
// scenario, PSV valve logic (open/closed with set pressure + blowdown),
// choked/subsonic relief flow, and inlet/discharge piping pressure drop.
//
// Explicit-Euler mass/energy balance on the vessel:
//   dM/dt = -mdot_relief
//   dU/dt = Q_in - mdot_relief * h_exit
// with (T, P, phase) recovered each step via the fixed-volume flash.

import type { Fluid } from './fluidDb';
import { flashMV, vapourSpecificEnthalpy, type FlashResult } from './flash';
import { fireHeatInput, vesselVolume, type VesselGeometry } from './fireHeat';
import { gasStateAtValve, reliefMassFlow, type ReliefValveConfig } from './relief';
import { inletPressureDrop, dischargePipeFlow, type PipeSpec } from './pipeFlow';
import { twoPhasePoints, phasePoint } from './properties';
import { prParams, solveZ } from './pr-eos';
import { satPressure } from './saturation';

export type ScenarioType = 'fire' | 'constantHeat';

export interface InitialConditions {
  T0: number; // K
  fillMode: 'partial' | 'liquidFull' | 'vaporOnly';
  liquidFillFrac?: number; // 0..1, used when fillMode === 'partial'
  P0?: number; // Pa gauge, used when fillMode is liquidFull or vaporOnly
}

export interface SimulationInputs {
  fluid: Fluid;
  vessel: VesselGeometry;
  initial: InitialConditions;
  scenario: ScenarioType;
  fireF: number;
  constantHeatKW: number;
  valve: ReliefValveConfig;
  inletPipe: PipeSpec;
  dischargePipe: PipeSpec;
  dischargeTerminalPressure: number; // Pa absolute
  atmPressure: number; // Pa
  totalTime: number; // s
  dt: number; // s
  muGas: number; // Pa.s
}

export interface TimeStepResult {
  t: number;
  T: number; // K
  P_gauge: number; // Pa
  twoPhase: boolean;
  isSupercritical: boolean;
  liquidVolFrac: number;
  vapourMassFrac: number;
  valveOpen: boolean;
  mdot: number; // kg/s
  choked: boolean;
  inletDp: number; // Pa
  inletDpFrac: number; // fraction of set pressure
  builtUpBackPressure_gauge: number; // Pa
  massInVessel: number; // kg
  fireHeatKW: number;
  totalMassRelieved: number; // kg, cumulative
}

export function initializeVessel(
  fluid: Fluid,
  vessel: VesselGeometry,
  ic: InitialConditions,
  atmPressure: number,
): { M: number; U: number } {
  const V = vesselVolume(vessel);
  const p = prParams(fluid);

  if (ic.fillMode === 'partial') {
    const fF = Math.min(0.995, Math.max(0.005, ic.liquidFillFrac ?? 0.5));
    const Psat = satPressure(ic.T0, fluid);
    const { liquid, vapour } = twoPhasePoints(ic.T0, Psat, fluid, p);
    const nLiquid = (fF * V) / liquid.v;
    const nVapour = ((1 - fF) * V) / vapour.v;
    const n0 = nLiquid + nVapour;
    const M = (n0 * fluid.MW) / 1000;
    const U = nLiquid * liquid.u + nVapour * vapour.u;
    return { M, U };
  }

  const desiredP = (ic.P0 ?? 0) + atmPressure;
  const Psat = satPressure(ic.T0, fluid);
  const P = ic.fillMode === 'liquidFull' ? Math.max(desiredP, Psat) : Math.min(desiredP, Psat);
  const { Zliq, Zvap } = solveZ(ic.T0, P, fluid, p);
  const Z = ic.fillMode === 'liquidFull' ? Zliq : Zvap;
  const pt = phasePoint(ic.T0, P, Z, fluid, p);
  const n0 = V / pt.v;
  const M = (n0 * fluid.MW) / 1000;
  const U = n0 * pt.u;
  return { M, U };
}

export function runSimulation(inputs: SimulationInputs): TimeStepResult[] {
  const { fluid, vessel, valve } = inputs;
  const V = vesselVolume(vessel);
  let { M, U } = initializeVessel(fluid, vessel, inputs.initial, inputs.atmPressure);

  const results: TimeStepResult[] = [];
  let valveOpen = false;
  let totalMassRelieved = 0;
  let prevT: number | undefined;
  let prevP2Guess = inputs.dischargeTerminalPressure;

  const nSteps = Math.max(1, Math.round(inputs.totalTime / inputs.dt));
  const setPressureAbs = valve.setPressure + inputs.atmPressure;
  const openPressure = setPressureAbs * (1 + valve.overpressureFrac);
  const reseatPressure = setPressureAbs * (1 - valve.blowdownFrac);

  for (let step = 0; step <= nSteps; step++) {
    const t = step * inputs.dt;
    const flash: FlashResult = flashMV(M, U, V, fluid, prevT);
    prevT = flash.T;

    const fireHeatKW =
      inputs.scenario === 'fire'
        ? fireHeatInput(vessel, flash.liquidVolFrac, inputs.fireF) / 1000
        : inputs.constantHeatKW;
    const Q = fireHeatKW * 1000; // W

    if (!valveOpen && flash.P >= openPressure) valveOpen = true;
    if (valveOpen && flash.P <= reseatPressure) valveOpen = false;

    let mdot = 0;
    let choked = true;
    let inletDp = 0;
    let inletDpFrac = 0;
    let backP_abs = inputs.dischargeTerminalPressure;

    if (valveOpen) {
      const gasState = gasStateAtValve(flash.T, flash.P, fluid);
      let P2 = prevP2Guess;
      let relief = reliefMassFlow(gasState, P2, fluid, valve);
      for (let outer = 0; outer < 3; outer++) {
        relief = reliefMassFlow(gasState, P2, fluid, valve);
        const disch = dischargePipeFlow(
          relief.mdot,
          flash.T,
          gasState.k,
          fluid,
          inputs.dischargePipe,
          inputs.dischargeTerminalPressure,
          inputs.muGas,
        );
        P2 = disch.builtUpBackPressure;
        backP_abs = P2;
      }
      mdot = relief.mdot;
      choked = relief.choked;
      prevP2Guess = P2;

      const inlet = inletPressureDrop(
        mdot,
        gasState.rho,
        inputs.muGas,
        inputs.inletPipe,
        setPressureAbs,
      );
      inletDp = inlet.dP;
      inletDpFrac = inlet.frac;
    }

    results.push({
      t,
      T: flash.T,
      P_gauge: flash.P - inputs.atmPressure,
      twoPhase: flash.twoPhase,
      isSupercritical: flash.isSupercritical,
      liquidVolFrac: flash.liquidVolFrac,
      vapourMassFrac: flash.vapourMassFrac,
      valveOpen,
      mdot,
      choked,
      inletDp,
      inletDpFrac,
      builtUpBackPressure_gauge: backP_abs - inputs.atmPressure,
      massInVessel: M,
      fireHeatKW,
      totalMassRelieved,
    });

    if (step === nSteps) break;

    const hOut = valveOpen ? vapourSpecificEnthalpy(flash.T, flash.P, fluid) : 0;
    const dM = -mdot * inputs.dt;
    const dU = (Q - mdot * hOut) * inputs.dt;
    M = Math.max(M + dM, V * 1e-4);
    U = U + dU;
    totalMassRelieved += mdot * inputs.dt;
  }

  return results;
}
