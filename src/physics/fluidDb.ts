// Pure-fluid property database.
//
// Critical properties, acentric factors and molecular weights are standard
// literature values (Poling, Prausnitz & O'Connell, "The Properties of
// Gases and Liquids"). Ideal-gas heat capacity polynomials are the
// Cp_ig/R = A + B*T + C*T^2 + D*T^-2 correlations tabulated in
// Smith/Van Ness/Abbott, "Introduction to Chemical Engineering
// Thermodynamics" (valid roughly 298-1500 K). These are good enough for
// conceptual / educational relief-sizing work, not a substitute for a
// validated process simulator or vendor physical-property package.

export interface FluidCpCoeffs {
  A: number;
  B: number; // multiplies T
  C: number; // multiplies T^2
  D: number; // multiplies T^-2
}

export interface Fluid {
  id: string;
  name: string;
  formula: string;
  MW: number; // g/mol
  Tc: number; // K
  Pc: number; // Pa
  omega: number; // acentric factor
  Zc: number; // critical compressibility (informational)
  cp: FluidCpCoeffs; // ideal gas Cp/R = A + B T + C T^2 + D T^-2
}

export const R_GAS = 8.314462618; // J/mol/K

export const FLUIDS: Fluid[] = [
  {
    id: 'propane',
    name: 'Propane',
    formula: 'C3H8',
    MW: 44.096,
    Tc: 369.83,
    Pc: 42.48e5,
    omega: 0.1523,
    Zc: 0.276,
    cp: { A: 1.213, B: 28.785e-3, C: -8.824e-6, D: 0 },
  },
  {
    id: 'n-butane',
    name: 'n-Butane',
    formula: 'C4H10',
    MW: 58.122,
    Tc: 425.12,
    Pc: 37.96e5,
    omega: 0.2002,
    Zc: 0.274,
    cp: { A: 1.935, B: 36.915e-3, C: -11.402e-6, D: 0 },
  },
  {
    id: 'isobutane',
    name: 'Isobutane',
    formula: 'C4H10',
    MW: 58.122,
    Tc: 407.85,
    Pc: 36.4e5,
    omega: 0.1844,
    Zc: 0.283,
    cp: { A: 1.677, B: 37.853e-3, C: -11.945e-6, D: 0 },
  },
  {
    id: 'propylene',
    name: 'Propylene',
    formula: 'C3H6',
    MW: 42.08,
    Tc: 364.85,
    Pc: 46.0e5,
    omega: 0.1424,
    Zc: 0.274,
    cp: { A: 1.637, B: 22.706e-3, C: -6.915e-6, D: 0 },
  },
  {
    id: 'ethane',
    name: 'Ethane',
    formula: 'C2H6',
    MW: 30.07,
    Tc: 305.32,
    Pc: 48.72e5,
    omega: 0.0995,
    Zc: 0.279,
    cp: { A: 1.131, B: 19.225e-3, C: -5.561e-6, D: 0 },
  },
  {
    id: 'ammonia',
    name: 'Ammonia',
    formula: 'NH3',
    MW: 17.031,
    Tc: 405.5,
    Pc: 113.5e5,
    omega: 0.2526,
    Zc: 0.242,
    cp: { A: 3.578, B: 3.02e-3, C: 0, D: -0.186e5 },
  },
  {
    id: 'co2',
    name: 'Carbon Dioxide',
    formula: 'CO2',
    MW: 44.01,
    Tc: 304.13,
    Pc: 73.77e5,
    omega: 0.2244,
    Zc: 0.274,
    cp: { A: 5.457, B: 1.045e-3, C: 0, D: -1.157e5 },
  },
  {
    id: 'nitrogen',
    name: 'Nitrogen',
    formula: 'N2',
    MW: 28.014,
    Tc: 126.2,
    Pc: 33.98e5,
    omega: 0.0372,
    Zc: 0.29,
    cp: { A: 3.28, B: 0.593e-3, C: 0, D: 0.04e5 },
  },
];

export function getFluid(id: string): Fluid {
  const f = FLUIDS.find((x) => x.id === id);
  if (!f) throw new Error(`Unknown fluid: ${id}`);
  return f;
}
