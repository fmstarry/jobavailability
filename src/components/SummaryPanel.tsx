import type { Fluid } from '../physics/fluidDb';
import type { TimeStepResult } from '../physics/simulate';
import { gasStateAtValve, requiredOrificeArea } from '../physics/relief';

export function SummaryPanel(props: {
  results: TimeStepResult[];
  fluid: Fluid;
  atmPressure: number;
  selectedOrificeArea_m2: number;
  Kd: number;
  Kc: number;
  setPressureBarg: number;
}) {
  const { results, fluid, atmPressure, selectedOrificeArea_m2, Kd, Kc, setPressureBarg } = props;
  if (results.length === 0) return null;

  let peak = results[0];
  for (const r of results) if (r.mdot > peak.mdot) peak = r;

  const maxP = Math.max(...results.map((r) => r.P_gauge));
  const maxT = Math.max(...results.map((r) => r.T));
  const maxInletFrac = Math.max(...results.map((r) => r.inletDpFrac));
  const maxBackP = Math.max(...results.map((r) => r.builtUpBackPressure_gauge));
  const anySupercritical = results.some((r) => r.isSupercritical);
  const valveOpened = results.some((r) => r.valveOpen);
  const finalMass = results[results.length - 1].massInVessel;
  const initialMass = results[0].massInVessel;
  const relievedPct = ((initialMass - finalMass) / initialMass) * 100;

  let requiredArea_mm2 = 0;
  if (peak.mdot > 0) {
    const gs = gasStateAtValve(peak.T, peak.P_gauge + atmPressure, fluid);
    requiredArea_mm2 = requiredOrificeArea(gs, peak.mdot, fluid, Kd, Kc) * 1e6;
  }
  const selectedArea_mm2 = selectedOrificeArea_m2 * 1e6;
  const areaOk = requiredArea_mm2 <= selectedArea_mm2;

  return (
    <div className="stat-grid">
      <div className="stat">
        <div className="label">Peak Pressure</div>
        <div className="value">{(maxP / 1e5).toFixed(2)} barg</div>
        <div className="sub">Set pressure: {setPressureBarg} barg</div>
      </div>
      <div className="stat">
        <div className="label">Peak Temperature</div>
        <div className="value">{(maxT - 273.15).toFixed(1)} degC</div>
      </div>
      <div className="stat">
        <div className="label">Peak Relief Flow</div>
        <div className="value">{peak.mdot.toFixed(2)} kg/s</div>
        <div className="sub">{peak.choked ? 'Choked (critical) flow' : 'Subsonic flow'}</div>
      </div>
      <div className="stat">
        <div className="label">Required vs Selected Orifice</div>
        <div className="value">
          {requiredArea_mm2.toFixed(0)} / {selectedArea_mm2.toFixed(0)} mm2
        </div>
        <div className="sub">
          <span className={`badge ${areaOk ? 'ok' : 'danger'}`}>{areaOk ? 'Adequate' : 'Undersized'}</span>
        </div>
      </div>
      <div className="stat">
        <div className="label">Max Inlet Pressure Loss</div>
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
        <div className="label">Valve Actuated?</div>
        <div className="value">
          <span className={`badge ${valveOpened ? 'warn' : 'ok'}`}>{valveOpened ? 'Yes' : 'No, stayed closed'}</span>
        </div>
      </div>
      <div className="stat">
        <div className="label">Supercritical Reached?</div>
        <div className="value">
          <span className={`badge ${anySupercritical ? 'danger' : 'ok'}`}>{anySupercritical ? 'Yes' : 'No'}</span>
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
