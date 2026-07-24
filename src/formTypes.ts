// UI-friendly form state (engineering units: barg, degC, mm, m, minutes)
// and the conversion into the SI SimulationInputs the physics engine uses.

import type { VesselOrientation } from './physics/fireHeat';
import type { ScenarioType, SimulationInputs } from './physics/simulate';
import { getFluid } from './physics/fluidDb';
import { API526_ORIFICES, type ValveType } from './physics/relief';

export interface FormState {
  fluidId: string;
  orientation: VesselOrientation;
  diameter_m: number;
  length_m: number;
  elevation_m: number;

  fillMode: 'partial' | 'liquidFull' | 'vaporOnly';
  T0_C: number;
  liquidFillPct: number; // 0-100
  P0_barg: number; // used for liquidFull / vaporOnly

  scenario: ScenarioType;
  fireF: number;
  confinedFire: boolean; // Worley 6.10.11.3.3: partially confined fires use A^1.0 instead of A^0.82
  constantHeatKW: number;

  setPressure_barg: number;
  overpressurePct: number;
  blowdownPct: number;
  orificeLetter: string; // or 'custom'
  customOrifice_mm2: number;
  Kd: number;
  Kc: number;
  valveType: ValveType;
  vesselWallFailureTemp_C: number; // Worley 6.10.11.4.2: 1100 degF (593 degC) for carbon steel

  inletDiameter_mm: number;
  inletLength_m: number;
  inletRoughness_mm: number;
  inletFittingsK: number;
  inletElevRise_m: number;

  dischargeDiameter_mm: number;
  dischargeLength_m: number;
  dischargeRoughness_mm: number;
  dischargeFittingsK: number;
  dischargeElevRise_m: number;
  dischargeBackPressure_barg: number; // superimposed/terminal backpressure

  atmPressure_bar: number;
  totalTime_min: number;
  dt_s: number;
  muGas_cP: number;
}

export function orificeArea_m2(form: FormState): number {
  if (form.orificeLetter === 'custom') return form.customOrifice_mm2 * 1e-6;
  const o = API526_ORIFICES.find((x) => x.letter === form.orificeLetter);
  return (o ? o.area_mm2 : 1841) * 1e-6;
}

export function toSimulationInputs(form: FormState): SimulationInputs {
  const fluid = getFluid(form.fluidId);
  const atmPressure = form.atmPressure_bar * 1e5;

  return {
    fluid,
    vessel: {
      orientation: form.orientation,
      diameter: form.diameter_m,
      length: form.length_m,
      elevation: form.elevation_m,
    },
    initial: {
      T0: form.T0_C + 273.15,
      fillMode: form.fillMode,
      liquidFillFrac: form.liquidFillPct / 100,
      P0: form.P0_barg * 1e5,
    },
    scenario: form.scenario,
    fireF: form.fireF,
    confinedFire: form.confinedFire,
    constantHeatKW: form.constantHeatKW,
    valve: {
      orificeArea: orificeArea_m2(form),
      Kd: form.Kd,
      Kc: form.Kc,
      setPressure: form.setPressure_barg * 1e5,
      overpressureFrac: form.overpressurePct / 100,
      blowdownFrac: form.blowdownPct / 100,
      atmPressure,
      valveType: form.valveType,
    },
    vesselWallFailureTemp: form.vesselWallFailureTemp_C + 273.15,
    inletPipe: {
      diameter: form.inletDiameter_mm / 1000,
      length: form.inletLength_m,
      roughness: form.inletRoughness_mm / 1000,
      fittingsK: form.inletFittingsK,
      elevationRise: form.inletElevRise_m,
    },
    dischargePipe: {
      diameter: form.dischargeDiameter_mm / 1000,
      length: form.dischargeLength_m,
      roughness: form.dischargeRoughness_mm / 1000,
      fittingsK: form.dischargeFittingsK,
      elevationRise: form.dischargeElevRise_m,
    },
    dischargeTerminalPressure: form.dischargeBackPressure_barg * 1e5 + atmPressure,
    atmPressure,
    totalTime: form.totalTime_min * 60,
    dt: form.dt_s,
    muGas: form.muGas_cP * 1e-3,
  };
}

export const PROPANE_FIRE_PRESET: FormState = {
  fluidId: 'propane',
  orientation: 'horizontal',
  diameter_m: 2.5,
  length_m: 8,
  elevation_m: 1,

  fillMode: 'partial',
  T0_C: 20,
  liquidFillPct: 85,
  P0_barg: 20,

  scenario: 'fire',
  fireF: 1.0,
  confinedFire: false,
  constantHeatKW: 500,

  setPressure_barg: 46,
  overpressurePct: 21,
  blowdownPct: 7,
  orificeLetter: 'M',
  customOrifice_mm2: 2323,
  Kd: 0.975,
  Kc: 1.0,
  valveType: 'conventional',
  vesselWallFailureTemp_C: 593,

  inletDiameter_mm: 150,
  inletLength_m: 3,
  inletRoughness_mm: 0.045,
  inletFittingsK: 1.5,
  inletElevRise_m: 0,

  dischargeDiameter_mm: 200,
  dischargeLength_m: 30,
  dischargeRoughness_mm: 0.045,
  dischargeFittingsK: 4,
  dischargeElevRise_m: 8,
  dischargeBackPressure_barg: 0,

  atmPressure_bar: 1.01325,
  totalTime_min: 45,
  dt_s: 0.25,
  muGas_cP: 0.01,
};
