# PSV Dynamic Sizing Modeller

A browser app for exploring the **dynamic** behaviour of pressure safety valve (PSV)
relief scenarios: a vessel's contents heating up (e.g. external pool fire), the
resulting thermal expansion / pressure rise, the PSV opening and cycling, and the
resulting flow through the inlet and discharge piping — all evolving over time, not
just a single steady-state sizing point.

Try the built-in preset: propane at 20 degC, 85% liquid fill, exposed to fire, with a
PSV set at 46 barg. You'll see the vessel pressure climb along the saturation curve
(thermal expansion of the liquid), the vessel run out of vapour space ("liquid-full"),
pressure spike steeply, the PSV open/cycle, and — depending on how the PSV and piping
are sized — the vessel state cross above the fluid's critical pressure.

## Running it

```bash
npm install
npm run dev
```

Open the printed local URL. `npm run build` produces a static production build in
`dist/`.

## What it models

- **Fluid thermodynamics**: a Peng-Robinson (1976) real-gas equation of state, with
  full departure-function enthalpy/entropy/Cv/Cp, evaluated for 8 common PSV-relevant
  fluids (propane, n-butane, isobutane, propylene, ethane, ammonia, CO2, nitrogen).
  Real-gas behaviour matters most exactly where the interesting dynamics happen: near
  and above the critical point, where ideal-gas assumptions break down.
- **Vessel energy/mass balance**: the vessel is treated as a fixed-volume control
  volume. At each time step its total mass and internal energy are "flashed" back to
  temperature, pressure and phase split (liquid+vapour, or single-phase
  liquid/vapour/supercritical) by solving where the PR-EOS-consistent internal energy
  matches, using volume/energy lever-rule mixing for two-phase states. Vapour pressure
  vs. temperature uses the Lee-Kesler/Pitzer corresponding-states correlation.
- **Fire heat input**: API 521 6th ed. correlation, `Q = 43,200 * F * A_wetted^0.82`
  (SI form of `Q = 21,000*F*A^0.82` Btu/hr, ft^2), with the liquid-wetted vessel shell
  area computed from real-time liquid level and capped at 7.62 m (25 ft) above grade.
  An alternative constant/user-specified heat input scenario is also available.
- **PSV relief flow**: choked and subsonic compressible-flow orifice equations (the
  same physical basis as API 520 Part I), using real-gas Z and k = Cp/Cv evaluated
  at valve-inlet conditions rather than tabulated ideal-gas coefficients. Standard
  API 526 orifice letters (D-T) are selectable, plus a custom area. Valve open/reseat
  logic follows set pressure, overpressure and blowdown. Valve type (conventional /
  balanced bellows / pilot operated) affects the backpressure sensitivity used in the
  stability check below.
- **Inlet piping**: Darcy-Weisbach pressure drop with real-gas density, checked
  against the 3%-of-set-pressure guideline both transiently and at the *rated*
  capacity at 10% overpressure (the fixed reference point the check is meant to use).
- **Discharge piping**: isothermal compressible pipe flow (ideal gas, k frozen at the
  real-gas value from the valve inlet), which chokes at Mach = 1/sqrt(k) rather than
  Mach = 1. This determines the built-up backpressure and Mach number at the PSV
  outlet, and feeds back into the valve's choked/subsonic flow decision.

## Alignment with Worley design guides (KS-PR-DEG-0130, KS-PR-DEG-0140)

This tool was built and cross-checked against Worley's Line Sizing Design Guide
(KS-PR-DEG-0130) and Pressure Relief System and Device Design Guide (KS-PR-DEG-0140).
Specific points of alignment:

- **Sizing basis**: KS-PR-DEG-0140 Section 5.2.2 states PSVs "shall be sized per the
  latest edition of API STD 520/521" — that is the basis used throughout (fire heat
  input, choked/subsonic relief flow, orifice areas).
- **Discharge piping method**: KS-PR-DEG-0130 Section 4.2 states isothermal
  compressible flow (not adiabatic) is the recommended gas-only method "for high Mach
  flows including finding the size and location of sonic shocks", and Section 7 notes
  on-plot lines are usually assumed isothermal. The discharge model uses exactly this,
  with Mach number checked against the KS-PR-DEG-0140 5.4.3.3/5.4.3.4 limit of 0.75,
  and momentum flux (rho\*v^2) checked against the KS-PR-DEG-0130 Table 4 relief-line
  limit of 200,000 kg/(m·s^2).
- **Required relieving rate, independent of the selected valve**: rather than backing
  a "required area" out of whatever the selected orifice itself flows (circular — it
  always equals the selected area), the required rate is computed from the vessel's
  M, U, V energy balance directly: the mass flow needed right now to hold dP/dt = 0
  given the current heat input, via `requiredReliefRate` in `src/physics/flash.ts`.
  This is valve-independent by construction (verified: identical result regardless of
  orifice size) and, per KS-PR-DEG-0140 Section 6.10.11.4.5, is the same
  direct-integration philosophy the guide recommends for supercritical fluids where
  the simple W = Q/lambda formula breaks down — except it's evaluated at every
  time step so it applies uniformly across two-phase, liquid-full and supercritical
  states without special-casing.
- **3% inlet rule at rated capacity**: KS-PR-DEG-0140 5.4.2.2 item 1 specifies the
  3% check use the *rated* capacity of the selected PRV at 10% overpressure, not the
  case's actual accumulation/flow — implemented as a distinct check alongside the
  transient inlet loss from the dynamic simulation.
- **Accumulation defaults**: 21% for the fire-case preset, 10% default otherwise, per
  KS-PR-DEG-0140 6.7.2.1 (ASME Section VIII); a tooltip notes the PED 10%-fixed
  exception (not applicable to fire cases).
- **Environmental factor F**: tooltip cites the KS-PR-DEG-0140 6.10.11.3.2 minimums
  (0.025 for fire-rated/well-maintained insulation, 0.3 for less-maintained/OSBL
  insulation, 1.0 bare) rather than a single rule-of-thumb value.
- **Partially confined fire**: optional toggle raises the wetted-area exponent from
  0.82 to 1.0 per KS-PR-DEG-0140 6.10.11.3.3.
- **Vessel wall failure temperature**: checked against a user-editable limit
  (default 593 degC / 1100 degF for carbon steel) per KS-PR-DEG-0140 6.10.11.4.2 —
  a relief device alone doesn't stop a vapour-filled vessel's wall temperature from
  climbing during continued fire exposure.
- **Valve stability/chatter check**: implements the conventional-valve criterion
  "Overpressure + Blowdown >= Backpressure + Total Inlet Pressure Drop" from
  KS-PR-DEG-0140 5.4.2.2, with the backpressure term scaled by 0.1 for balanced
  bellows/pilot-operated valves (which are largely isolated from backpressure), and
  is evaluated continuously through the transient rather than only at design
  conditions.
- **Near-critical flag**: separately flags T >= 90% of Tc (not just T >= Tc / P >= Pc)
  per KS-PR-DEG-0140 6.10.11.4.1 item 2, which identifies that threshold as where the
  standard liquid-boiloff (W = Q/lambda) sizing approach stops being reliable.

## Known limitations (read before using this for real design)

This is a conceptual/educational modelling tool, not a substitute for a validated
process simulator, vendor-certified sizing software, or a detailed hand calculation
reviewed by a process/relief systems engineer:

- Fluid property correlations (vapour pressure, ideal-gas Cp, PR-EOS parameters) are
  standard literature values good to a few percent for common fluids — not
  vendor-grade equations of state.
- The vessel and PR-EOS liquid density/molar volume are not tuned with a volume-shift
  correction, so liquid density (and hence liquid-full timing) can be off by more than
  the vapour-phase properties.
- Near and above the critical point, real Cp/Cv can diverge; a numerical clamp keeps
  the relief-flow calculation stable but the resulting flow there is approximate —
  supercritical PSV sizing is a recognized hard problem industry-wide and generally
  needs specialist methods beyond any simple orifice equation.
- No two-phase (flashing liquid/vapour) relief flow model (e.g. HEM/omega method) is
  implemented — the relief-flow model assumes a single vapour (or dense supercritical)
  phase at the valve inlet. This matters most for two-phase/flashing relief through
  the discharge line, which isn't modelled either (discharge piping assumes single-
  phase gas).
- Vessel heads are neglected (volume and wetted area use a bare cylinder).
- The API 521 fire-heat environment factor F is taken as a direct input (with the
  KS-PR-DEG-0140 minimum values noted in the UI) rather than computed from the
  standard's insulation-conductance formula.
- Backpressure correction (Kb) for conventional valves is handled via the physically
  based choked/subsonic flow switch rather than the API 520 empirical Kb charts;
  balanced bellows/pilot valve capacity de-rating with backpressure (supplier curves)
  isn't modelled — only their reduced sensitivity in the stability/chatter check.
- No inlet-piping acoustic/wave (water-hammer) stability analysis (KS-PR-DEG-0140
  5.4.2.2 item 9's force-balance method) — only the steady-state 3% and dP-margin
  checks.
- Blocked-outlet, tube-rupture, and other non-thermal relief contingencies aren't
  modelled — the tool covers external fire and user-specified constant heat input.
- The discharge isothermal model holds T constant along the line for the pressure/
  Mach solve (the Worley/Hydra on-plot simplification); the separately reported exit
  static temperature (adiabatic, kinetic-energy-corrected) is informational only, per
  KS-PR-DEG-0140 5.4.3.2 item 4's note on brittle-fracture screening at high Mach.

## Project layout

- `src/physics/` — the simulation engine (fluid database, PR EOS, saturation
  correlation, vessel flash, fire heat input, PSV relief flow, pipe flow, and the
  time-integration loop). Framework-independent, no UI dependencies.
- `src/components/` — the React UI (input forms, summary stats, time-series charts,
  P-T phase diagram).
- `src/formTypes.ts` — engineering-unit form state and its conversion to the physics
  engine's SI inputs, plus the propane fire-case preset.
