import type { Fluid } from '../physics/fluidDb';
import type { TimeStepResult } from '../physics/simulate';
import {
  gasStateAtValve,
  requiredOrificeArea,
  ratedCapacityAt10PctOverpressure,
  nextStandardOrifice,
  type ReliefValveConfig,
} from '../physics/relief';
import { inletPressureDrop, type PipeSpec } from '../physics/pipeFlow';

export function SummaryPanel(props: {
  results: TimeStepResult[];
  fluid: Fluid;
  atmPressure: number;
  selectedOrificeArea_m2: number;
  valve: ReliefValveConfig;
  setPressureBarg: number;
  inletPipe: PipeSpec;
  muGas: number;
  onApplyOrifice?: (letter: string) => void;
}) {
  const { results, fluid, atmPressure, selectedOrificeArea_m2, valve, setPressureBarg, inletPipe, muGas, onApplyOrifice } =
    props;
  if (results.length === 0) return null;

  let peak = results[0];
  for (const r of results) if (r.mdot > peak.mdot) peak = r;

  // Valve-independent required relieving rate (see requiredReliefRate in
  // flash.ts): the rate needed to hold dP/dt = 0 given the heat input,
  // derived from the M,U,V energy balance rather than backed out of
  // whatever the selected orifice itself happens to flow (which is
  // circular -- it always equals the selected area).
  let peakRequired = results[0];
  for (const r of results) if (r.requiredReliefRate > peakRequired.requiredReliefRate) peakRequired = r;

  const maxP = Math.max(...results.map((r) => r.P_gauge));
  const maxT = Math.max(...results.map((r) => r.T));
  const maxInletFrac = Math.max(...results.map((r) => r.inletDpFrac));
  const maxBackP = Math.max(...results.map((r) => r.builtUpBackPressure_gauge));
  const maxExitMach = Math.max(...results.map((r) => r.dischargeExitMach));
  const maxRhoV2 = Math.max(...results.map((r) => r.dischargeRhoV2Exit));
  const anySupercritical = results.some((r) => r.isSupercritical);
  const anyNearCritical = results.some((r) => r.nearCritical);
  const anyWallExceeded = results.some((r) => r.wallTempExceeded);
  const openResults = results.filter((r) => r.valveOpen);
  const minStabilityMargin = openResults.length
    ? Math.min(...openResults.map((r) => r.stabilityMarginPa))
    : null;
  const valveOpened = results.some((r) => r.valveOpen);
  const finalMass = results[results.length - 1].massInVessel;
  const initialMass = results[0].massInVessel;
  const relievedPct = ((initialMass - finalMass) / initialMass) * 100;

  let requiredArea_mm2 = 0;
  if (peakRequired.requiredReliefRate > 0) {
    const gs = gasStateAtValve(peakRequired.T, peakRequired.P_gauge + atmPressure, fluid);
    requiredArea_mm2 = requiredOrificeArea(gs, peakRequired.requiredReliefRate, fluid, valve.Kd, valve.Kc) * 1e6;
  }
  const selectedArea_mm2 = selectedOrificeArea_m2 * 1e6;
  const areaOk = requiredArea_mm2 <= selectedArea_mm2;
  const suggested = requiredArea_mm2 > 0 ? nextStandardOrifice(requiredArea_mm2 / 1e6) : null;

  // The authoritative check that the selected orifice + piping combo
  // actually holds the vessel within the allowable accumulated pressure,
  // per the dynamic simulation (this is what ultimately matters -- the
  // required-rate/area figures above are the sizing estimate that feeds
  // into orifice selection *before* this check confirms it).
  const allowablePressure_gauge = valve.setPressure * (1 + valve.overpressureFrac);
  const accumulationOk = maxP <= allowablePressure_gauge * 1.001;

  // Worley KS-PR-DEG-0140 5.4.2.2 item 1: the 3% inlet-loss rule is
  // checked against the *rated* capacity of the selected PRV at 10%
  // overpressure -- a fixed reference, not the transient simulated flow.
  const rated = ratedCapacityAt10PctOverpressure(peak.T, setPressureBarg * 1e5, atmPressure, fluid, {
    ...valve,
    orificeArea: selectedOrificeArea_m2,
  });
  const ratedInlet = inletPressureDrop(
    rated.mdot,
    rated.state.rho,
    muGas,
    inletPipe,
    setPressureBarg * 1e5 + atmPressure,
  );
  const ratedInletOk = ratedInlet.frac <= 0.03;

  return (
    <div className="stat-grid">
      <div className="stat">
        <div className="label">Peak Pressure vs Allowable Accumulation</div>
        <div className="value">
          {(maxP / 1e5).toFixed(2)} / {(allowablePressure_gauge / 1e5).toFixed(2)} barg
        </div>
        <div className="sub">
          <span className={`badge ${accumulationOk ? 'ok' : 'danger'}`}>
            {accumulationOk ? 'Within accumulation' : 'Exceeds accumulation'}
          </span>{' '}
          Set pressure: {setPressureBarg} barg
        </div>
      </div>
      <div className="stat">
        <div className="label">Peak Temperature</div>
        <div className="value">{(maxT - 273.15).toFixed(1)} degC</div>
        <div className="sub">
          <span className={`badge ${anyWallExceeded ? 'danger' : 'ok'}`}>
            {anyWallExceeded ? 'Exceeds wall failure temp.' : 'Below wall failure temp.'}
          </span>
        </div>
      </div>
      <div className="stat">
        <div className="label">Required Relief Rate</div>
        <div className="value">{peakRequired.requiredReliefRate.toFixed(2)} kg/s</div>
        <div className="sub">
          Valve-independent (M,U,V energy balance) at {(peakRequired.T - 273.15).toFixed(0)} degC /{' '}
          {(peakRequired.P_gauge / 1e5).toFixed(1)} barg
        </div>
      </div>
      <div className="stat">
        <div className="label">Required vs Selected Orifice</div>
        <div className="value">
          {requiredArea_mm2.toFixed(0)} / {selectedArea_mm2.toFixed(0)} mm2
        </div>
        <div className="sub">
          <span className={`badge ${areaOk ? 'ok' : 'danger'}`}>{areaOk ? 'Adequate' : 'Undersized'}</span>
          {!areaOk && suggested && onApplyOrifice && (
            <>
              {' '}
              <button
                className="secondary"
                type="button"
                style={{ padding: '2px 8px', fontSize: 11 }}
                onClick={() => onApplyOrifice(suggested.letter)}
              >
                Use {suggested.letter} ({suggested.area_mm2} mm2)
              </button>
            </>
          )}
        </div>
      </div>
      <div className="stat">
        <div className="label">Inlet Loss at Rated Capacity</div>
        <div className="value">{(ratedInlet.frac * 100).toFixed(2)}%</div>
        <div className="sub">
          <span className={`badge ${ratedInletOk ? 'ok' : 'danger'}`}>
            {ratedInletOk ? 'Within 3% rule' : 'Exceeds 3% rule'}
          </span>{' '}
          at {rated.mdot.toFixed(2)} kg/s rated (10% OP)
        </div>
      </div>
      <div className="stat">
        <div className="label">Max Transient Inlet Loss</div>
        <div className="value">{(maxInletFrac * 100).toFixed(2)}%</div>
        <div className="sub">
          <span className={`badge ${maxInletFrac <= 0.03 ? 'ok' : 'danger'}`}>
            {maxInletFrac <= 0.03 ? 'Within 3% rule' : 'Exceeds 3% rule'}
          </span>
        </div>
      </div>
      <div className="stat">
        <div className="label">Max Built-Up Backpressure</div>
        <div className="value">{(maxBackP / 1e5).toFixed(2)} barg</div>
        <div className="sub">
          {setPressureBarg > 0 ? `${((maxBackP / 1e5 / setPressureBarg) * 100).toFixed(0)}% of set pressure` : ''}
        </div>
      </div>
      <div className="stat">
        <div className="label">Max Discharge Mach Number</div>
        <div className="value">{maxExitMach.toFixed(2)}</div>
        <div className="sub">
          <span className={`badge ${maxExitMach <= 0.75 ? 'ok' : 'danger'}`}>
            {maxExitMach <= 0.75 ? 'Within 0.75 limit' : 'Exceeds 0.75 limit'}
          </span>
        </div>
      </div>
      <div className="stat">
        <div className="label">Max Discharge rho*V^2</div>
        <div className="value">{(maxRhoV2 / 1000).toFixed(0)} kPa</div>
        <div className="sub">
          <span className={`badge ${maxRhoV2 <= 200000 ? 'ok' : 'warn'}`}>
            {maxRhoV2 <= 200000 ? 'Within 200,000 kg/(m.s2)' : 'Exceeds 200,000 kg/(m.s2)'}
          </span>
        </div>
      </div>
      <div className="stat">
        <div className="label">Valve Stability Margin</div>
        <div className="value">
          {minStabilityMargin === null ? 'n/a' : `${(minStabilityMargin / 1e5).toFixed(2)} bar`}
        </div>
        <div className="sub">
          {minStabilityMargin === null ? (
            'Valve did not open'
          ) : (
            <span className={`badge ${minStabilityMargin >= 0 ? 'ok' : 'danger'}`}>
              {minStabilityMargin >= 0 ? 'Stable (no chatter indicated)' : 'Chatter risk'}
            </span>
          )}
        </div>
      </div>
      <div className="stat">
        <div className="label">Valve Actuated?</div>
        <div className="value">
          <span className={`badge ${valveOpened ? 'warn' : 'ok'}`}>{valveOpened ? 'Yes' : 'No, stayed closed'}</span>
        </div>
        <div className="sub">
          {valveOpened
            ? `Peak actual flow through installed valve: ${peak.mdot.toFixed(2)} kg/s (${peak.choked ? 'choked' : 'subsonic'})`
            : ''}
        </div>
      </div>
      <div className="stat">
        <div className="label">Supercritical / Near-Critical?</div>
        <div className="value">
          <span className={`badge ${anySupercritical ? 'danger' : anyNearCritical ? 'warn' : 'ok'}`}>
            {anySupercritical ? 'Supercritical' : anyNearCritical ? 'Near-critical (>90% Tc)' : 'No'}
          </span>
        </div>
        <div className="sub">
          Fluid critical point: {(fluid.Tc - 273.15).toFixed(1)} degC / {(fluid.Pc / 1e5).toFixed(1)} bara
        </div>
      </div>
      <div className="stat">
        <div className="label">Inventory Relieved</div>
        <div className="value">{relievedPct.toFixed(1)}%</div>
        <div className="sub">
          {(initialMass - finalMass).toFixed(0)} kg of {initialMass.toFixed(0)} kg
        </div>
      </div>
    </div>
  );
}
