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
  logic follows set pressure, overpressure and blowdown.
- **Inlet piping**: Darcy-Weisbach pressure drop with real-gas density, checked
  against the API 520/521 3%-of-set-pressure guideline.
- **Discharge piping**: an ideal-gas adiabatic (Fanno-flow) compressible model,
  consistent with API 520 Part II practice, determines the built-up backpressure at
  the PSV outlet — including detecting when the discharge line itself chokes.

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
  phase at the valve inlet.
- Vessel heads are neglected (volume and wetted area use a bare cylinder).
- The API 521 fire-heat environment factor F is taken as a direct input rather than
  computed from the standard's insulation-conductance formula.
- Backpressure correction (Kb) for conventional valves is handled via the physically
  based choked/subsonic flow switch rather than the API 520 empirical Kb charts.

## Project layout

- `src/physics/` — the simulation engine (fluid database, PR EOS, saturation
  correlation, vessel flash, fire heat input, PSV relief flow, pipe flow, and the
  time-integration loop). Framework-independent, no UI dependencies.
- `src/components/` — the React UI (input forms, summary stats, time-series charts,
  P-T phase diagram).
- `src/formTypes.ts` — engineering-unit form state and its conversion to the physics
  engine's SI inputs, plus the propane fire-case preset.
