// Inlet and discharge piping pressure-drop models.
//
// Inlet piping (vessel nozzle -> PSV inlet flange): short, high-pressure,
// so real-gas density from the vessel flash is used with a standard
// Darcy-Weisbach calculation. Worley KS-PR-DEG-0140 Section 5.4.2.2 (citing
// ASME Section VIII Appendix M and API 520 Part I) requires the total
// non-recoverable inlet pressure loss to stay within 3% of set pressure to
// avoid valve chatter/instability.
//
// Discharge piping (PSV outlet -> flare/atmosphere) can run at high Mach
// number. Worley KS-PR-DEG-0130 Section 4.2 (Hydra) states isothermal
// compressible flow is the recommended gas-only method "for high Mach
// flows including finding the size and location of sonic shocks", and
// Section 7 notes on-plot lines are usually assumed isothermal -- so this
// model solves the isothermal compressible pipe-flow equation (not
// adiabatic Fanno flow) to get the built-up backpressure at the valve
// outlet and the Mach number/choking location, with k frozen at the
// real-gas value computed at the valve inlet. Worley KS-PR-DEG-0140
// Section 5.4.3.3/5.4.3.4 caps the discharge Mach number at 0.75.
//
// Isothermal flow chokes at M = 1/sqrt(k) (not M = 1, as in adiabatic
// Fanno flow) -- that lower limit is enforced when solving for the exit
// condition. Because the isothermal assumption does not itself capture
// the temperature drop from kinetic energy at high Mach (Section 5.4.3.2
// item 4 -- relevant to brittle-fracture screening), the adiabatic/
// stagnation static temperature at the exit Mach number is also reported
// separately, informationally, alongside the isothermal hydraulic result.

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

export interface DischargeResult {
  builtUpBackPressure: number; // Pa absolute, at PSV outlet flange
  exitMach: number;
  inletMach: number;
  exitChoked: boolean; // isothermal choking, i.e. exit Mach reached 1/sqrt(k)
  velocityInlet: number;
  velocityExit: number;
  rhoV2Exit: number; // kg/(m.s^2), momentum flux at the exit (governing point)
  staticTemperatureExit: number; // K, adiabatic/stagnation-corrected static T at exit Mach
}

// Isothermal compressible pipe flow (ideal gas), per Worley/Hydra guidance
// for high-Mach discharge lines:
//   P1^2 - P2^2 = G^2 * Rspec * T * [ f*L/D + sum(K) + 2*ln(P1/P2) ]
// with mass flux G = mdot/A constant (constant-area pipe), T held at the
// valve-inlet stagnation temperature (on-plot isothermal assumption), and
// isothermal choking at exit Mach = 1/sqrt(k).
export function dischargePipeFlow(
  mdot: number,
  T0: number, // K, ~valve inlet vessel temperature (held constant along the line)
  k: number,
  fluid: Fluid,
  pipe: PipeSpec,
  terminalPressure: number, // Pa absolute at pipe exit (atmosphere or flare header)
  muGas = 1.1e-5,
): DischargeResult {
  const A = (Math.PI / 4) * pipe.diameter * pipe.diameter;
  const Rspec = R_GAS / (fluid.MW / 1000);
  const G = mdot / A;
  const T = T0;
  const c = Math.sqrt(k * Rspec * T);
  const machAt = (P: number) => G * Rspec * T / (P * c);

  // Isothermal choking: max mass flux at a given exit pressure occurs at
  // M = 1/sqrt(k). If the nominal terminal pressure would require a
  // higher Mach than that, the line is choked there instead.
  const Mchoke = 1 / Math.sqrt(k);
  let P2 = terminalPressure;
  let exitChoked = false;
  if (machAt(terminalPressure) > Mchoke) {
    exitChoked = true;
    // At choking: v = c/sqrt(k), rho = G / v  =>  P2 = G * sqrt(Rspec*T)
    P2 = G * Math.sqrt(Rspec * T);
  }
  const M2 = machAt(P2);

  let f = 0.02;
  let P1 = P2;
  for (let iter = 0; iter < 8; iter++) {
    const KLD = f * (pipe.length / pipe.diameter) + pipe.fittingsK;
    // Fixed-point solve of P1^2 = P2^2 + G^2*Rspec*T*(KLD + 2 ln(P1/P2)).
    let P1guess = Math.sqrt(P2 * P2 + G * G * Rspec * T * KLD);
    for (let i = 0; i < 25; i++) {
      const rhs = P2 * P2 + G * G * Rspec * T * (KLD + 2 * Math.log(P1guess / P2));
      P1guess = Math.sqrt(Math.max(rhs, P2 * P2 * 1.0000001));
    }
    P1 = P1guess;
    const rho1 = P1 / (Rspec * T);
    const v1 = G / rho1;
    const Re = (rho1 * v1 * pipe.diameter) / muGas;
    f = frictionFactor(Re, pipe.roughness / pipe.diameter);
  }

  const M1 = machAt(P1);
  const v1 = M1 * c;
  const v2 = M2 * c;
  const rho2 = G / v2;
  const staticTemperatureExit = T0 / (1 + ((k - 1) / 2) * M2 * M2);

  return {
    builtUpBackPressure: P1,
    exitMach: M2,
    inletMach: M1,
    exitChoked,
    velocityInlet: v1,
    velocityExit: v2,
    rhoV2Exit: rho2 * v2 * v2,
    staticTemperatureExit,
  };
}
