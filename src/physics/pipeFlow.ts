// Inlet and discharge piping pressure-drop models.
//
// Inlet piping (vessel nozzle -> PSV inlet flange): short, high-pressure,
// so real-gas density from the vessel flash is used with a standard
// Darcy-Weisbach calculation. API 520/521 recommend the total inlet
// pressure loss stay within 3% of set pressure to avoid valve chatter.
//
// Discharge piping (PSV outlet -> flare/atmosphere): pressures here are
// much lower (near atmospheric to a few bar), so -- consistent with API
// 520 Part II practice -- an ideal-gas compressible (Fanno-flow) model is
// used, with k frozen at the real-gas value computed at the valve inlet.
// This determines the built-up backpressure at the valve outlet, which
// feeds back into the valve's choked/subsonic flow decision.

import { R_GAS, type Fluid } from './fluidDb';

export interface PipeSpec {
  diameter: number; // m (ID)
  length: number; // m
  roughness: number; // m (absolute roughness)
  fittingsK: number; // sum of K for elbows/tees/valves etc.
  elevationRise: number; // m (exit above inlet), used for static head only
}

function frictionFactor(Re: number, relRough: number): number {
  if (Re < 2300) return 64 / Math.max(Re, 1);
  // Swamee-Jain explicit approximation to Colebrook-White.
  const term = relRough / 3.7 + 5.74 / Math.pow(Re, 0.9);
  return 0.25 / Math.pow(Math.log10(term), 2);
}

export interface InletDropResult {
  dP: number; // Pa
  velocity: number; // m/s
  frac: number; // dP / setPressure
}

// Incompressible-analog Darcy-Weisbach inlet loss using real-gas density.
export function inletPressureDrop(
  mdot: number,
  rho: number,
  mu: number,
  pipe: PipeSpec,
  setPressure: number,
): InletDropResult {
  const A = (Math.PI / 4) * pipe.diameter * pipe.diameter;
  if (mdot <= 0) return { dP: 0, velocity: 0, frac: 0 };
  const v = mdot / (rho * A);
  const Re = (rho * v * pipe.diameter) / Math.max(mu, 1e-8);
  const f = frictionFactor(Re, pipe.roughness / pipe.diameter);
  const dP =
    (f * (pipe.length / pipe.diameter) + pipe.fittingsK) * (0.5 * rho * v * v) +
    rho * 9.81 * pipe.elevationRise;
  return { dP, velocity: v, frac: dP / setPressure };
}

function fannoParam(M: number, k: number): number {
  const M2 = M * M;
  return (1 - M2) / (k * M2) + ((k + 1) / (2 * k)) * Math.log(((k + 1) * M2) / (2 + (k - 1) * M2));
}

export interface DischargeResult {
  builtUpBackPressure: number; // Pa absolute, at PSV outlet flange
  exitMach: number;
  inletMach: number;
  exitChoked: boolean;
  velocityInlet: number;
}

// Solve for M in (0,1) such that f(M) matches target via bisection,
// where f is monotonic increasing.
function bisectIncreasing(f: (m: number) => number, target: number, lo: number, hi: number): number {
  let a = lo,
    b = hi;
  for (let i = 0; i < 60; i++) {
    const mid = 0.5 * (a + b);
    if (f(mid) < target) a = mid;
    else b = mid;
  }
  return 0.5 * (a + b);
}

export function dischargePipeFlow(
  mdot: number,
  T0: number, // K, stagnation temp (~valve inlet vessel temperature)
  k: number,
  fluid: Fluid,
  pipe: PipeSpec,
  terminalPressure: number, // Pa absolute at pipe exit (atmosphere or flare header)
  muGas = 1.1e-5,
): DischargeResult {
  const A = (Math.PI / 4) * pipe.diameter * pipe.diameter;
  const Rspec = R_GAS / (fluid.MW / 1000);
  const G = mdot / A;

  const Tof = (M: number) => T0 / (1 + ((k - 1) / 2) * M * M);
  const massFluxAt = (M: number, P: number) => {
    const T = Tof(M);
    const rho = P / (Rspec * T);
    const c = Math.sqrt(k * Rspec * T);
    return rho * M * c;
  };

  let f = 0.02;
  let M1 = 0,
    M2 = 0,
    P1 = terminalPressure,
    exitChoked = false;

  for (let iter = 0; iter < 6; iter++) {
    const gAtExit = (M: number) => massFluxAt(M, terminalPressure);
    if (gAtExit(1 - 1e-6) < G) {
      exitChoked = true;
      M2 = 1;
      const T2 = Tof(1);
      const c2 = Math.sqrt(k * Rspec * T2);
      const rho2 = G / c2;
      P1 = rho2 * Rspec * T2; // actual static pressure at (choked) exit
    } else {
      exitChoked = false;
      M2 = bisectIncreasing(gAtExit, G, 1e-5, 1 - 1e-6);
    }
    const fLD = f * (pipe.length / pipe.diameter) + pipe.fittingsK;
    const targetFanno = fannoParam(M2, k) + fLD;
    // FannoParam is decreasing in M; solve M1 in (eps, M2) with
    // fannoParam(M1) == targetFanno via bisection on a decreasing fn.
    let lo = 1e-5,
      hi = M2;
    for (let i = 0; i < 60; i++) {
      const mid = 0.5 * (lo + hi);
      if (fannoParam(mid, k) > targetFanno) lo = mid;
      else hi = mid;
    }
    M1 = 0.5 * (lo + hi);
    const T1 = Tof(M1);
    const T2b = Tof(M2);
    const Pexit = exitChoked ? P1 : terminalPressure;
    const Pinlet =
      Pexit *
      (M2 / M1) *
      Math.sqrt((1 + ((k - 1) / 2) * M1 * M1) / (1 + ((k - 1) / 2) * M2 * M2));

    const rho1 = Pinlet / (Rspec * T1);
    const v1 = M1 * Math.sqrt(k * Rspec * T1);
    const Re = (rho1 * v1 * pipe.diameter) / muGas;
    f = frictionFactor(Re, pipe.roughness / pipe.diameter);
    P1 = Pinlet;
    void T2b;
  }

  const T1 = Tof(M1);
  const v1 = M1 * Math.sqrt(k * Rspec * T1);

  return {
    builtUpBackPressure: P1,
    exitMach: M2,
    inletMach: M1,
    exitChoked,
    velocityInlet: v1,
  };
}
