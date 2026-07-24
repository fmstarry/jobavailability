import { FLUIDS } from '../physics/fluidDb';
import { API526_ORIFICES } from '../physics/relief';
import type { FormState } from '../formTypes';
import { NumField, SelectField, Card } from './Fields';

type Setter = (patch: Partial<FormState>) => void;

export function InputsPanel(props: {
  form: FormState;
  setForm: Setter;
  onRun: () => void;
  onPreset: () => void;
  running: boolean;
}) {
  const { form, setForm, onRun, onPreset, running } = props;

  return (
    <div>
      <div className="preset-row">
        <button className="secondary" onClick={onPreset} type="button">
          Load propane fire-case preset (46 barg)
        </button>
      </div>

      <Card title="Fluid & Vessel">
        <div className="field-grid">
          <SelectField
            label="Fluid"
            value={form.fluidId}
            onChange={(v) => setForm({ fluidId: v })}
            options={FLUIDS.map((f) => ({ value: f.id, label: `${f.name} (${f.formula})` }))}
            span2
          />
          <SelectField
            label="Orientation"
            value={form.orientation}
            onChange={(v) => setForm({ orientation: v })}
            options={[
              { value: 'horizontal', label: 'Horizontal' },
              { value: 'vertical', label: 'Vertical' },
            ]}
          />
          <NumField
            label="Elevation above grade"
            unit="m"
            value={form.elevation_m}
            onChange={(v) => setForm({ elevation_m: v })}
          />
          <NumField
            label="Diameter"
            unit="m"
            value={form.diameter_m}
            step={0.1}
            onChange={(v) => setForm({ diameter_m: v })}
          />
          <NumField
            label="Tan-tan length"
            unit="m"
            value={form.length_m}
            step={0.1}
            onChange={(v) => setForm({ length_m: v })}
          />
        </div>
        <p className="hint">
          Vessel simplified as a bare cylinder (head volume/area neglected). Fire wetted area is
          capped at 7.62 m (25 ft) above grade per API 521.
        </p>
      </Card>

      <Card title="Initial Conditions">
        <div className="field-grid">
          <NumField
            label="Storage temperature"
            unit="degC"
            value={form.T0_C}
            onChange={(v) => setForm({ T0_C: v })}
          />
          <SelectField
            label="Fill condition"
            value={form.fillMode}
            onChange={(v) => setForm({ fillMode: v })}
            options={[
              { value: 'partial', label: 'Liquid + vapour (equilibrium)' },
              { value: 'liquidFull', label: 'Liquid-full (no vapour space)' },
              { value: 'vaporOnly', label: 'Vapour/gas only' },
            ]}
          />
          {form.fillMode === 'partial' && (
            <NumField
              label="Liquid fill"
              unit="% volume"
              value={form.liquidFillPct}
              min={1}
              max={99}
              onChange={(v) => setForm({ liquidFillPct: v })}
            />
          )}
          {form.fillMode !== 'partial' && (
            <NumField
              label="Initial pressure"
              unit="barg"
              value={form.P0_barg}
              onChange={(v) => setForm({ P0_barg: v })}
            />
          )}
        </div>
        <p className="hint">
          {form.fillMode === 'partial'
            ? 'With a vapour space present, the initial pressure is fixed by equilibrium: P = Psat(T). It is computed automatically, not entered.'
            : form.fillMode === 'liquidFull'
              ? 'No vapour space: pressure is a free (subcooled/compressed liquid) variable, must be >= Psat(T).'
              : 'No liquid: pressure is a free variable, must be <= Psat(T) unless supercritical.'}
        </p>
      </Card>

      <Card title="Relief Scenario">
        <div className="field-grid">
          <SelectField
            label="Scenario"
            value={form.scenario}
            onChange={(v) => setForm({ scenario: v })}
            options={[
              { value: 'fire', label: 'External pool fire (API 521)' },
              { value: 'constantHeat', label: 'Constant heat input' },
            ]}
            span2
          />
          {form.scenario === 'fire' ? (
            <NumField
              label="Environment factor F"
              value={form.fireF}
              step={0.05}
              onChange={(v) => setForm({ fireF: v })}
              title="1.0 bare vessel; ~0.3 insulated (typical); consult API 521 Table 5 for rigorous values"
            />
          ) : (
            <NumField
              label="Heat input"
              unit="kW"
              value={form.constantHeatKW}
              onChange={(v) => setForm({ constantHeatKW: v })}
            />
          )}
        </div>
      </Card>

      <Card title="PSV">
        <div className="field-grid">
          <NumField
            label="Set pressure"
            unit="barg"
            value={form.setPressure_barg}
            onChange={(v) => setForm({ setPressure_barg: v })}
          />
          <NumField
            label="Overpressure"
            unit="%"
            value={form.overpressurePct}
            onChange={(v) => setForm({ overpressurePct: v })}
          />
          <NumField
            label="Blowdown"
            unit="%"
            value={form.blowdownPct}
            onChange={(v) => setForm({ blowdownPct: v })}
          />
          <SelectField
            label="Orifice (API 526)"
            value={form.orificeLetter}
            onChange={(v) => setForm({ orificeLetter: v })}
            options={[
              ...API526_ORIFICES.map((o) => ({
                value: o.letter,
                label: `${o.letter} (${o.area_mm2} mm2)`,
              })),
              { value: 'custom', label: 'Custom' },
            ]}
          />
          {form.orificeLetter === 'custom' && (
            <NumField
              label="Orifice area"
              unit="mm2"
              value={form.customOrifice_mm2}
              onChange={(v) => setForm({ customOrifice_mm2: v })}
            />
          )}
          <NumField
            label="Kd"
            value={form.Kd}
            step={0.005}
            onChange={(v) => setForm({ Kd: v })}
          />
          <NumField
            label="Kc"
            value={form.Kc}
            step={0.05}
            onChange={(v) => setForm({ Kc: v })}
          />
        </div>
      </Card>

      <Card title="Inlet Piping (vessel to PSV)">
        <div className="field-grid">
          <NumField
            label="ID"
            unit="mm"
            value={form.inletDiameter_mm}
            onChange={(v) => setForm({ inletDiameter_mm: v })}
          />
          <NumField
            label="Length"
            unit="m"
            value={form.inletLength_m}
            onChange={(v) => setForm({ inletLength_m: v })}
          />
          <NumField
            label="Roughness"
            unit="mm"
            value={form.inletRoughness_mm}
            step={0.001}
            onChange={(v) => setForm({ inletRoughness_mm: v })}
          />
          <NumField
            label="Sum of K (fittings)"
            value={form.inletFittingsK}
            onChange={(v) => setForm({ inletFittingsK: v })}
          />
        </div>
        <p className="hint">API 520/521 recommend inlet loss stay within 3% of set pressure.</p>
      </Card>

      <Card title="Discharge Piping (PSV to flare/atmosphere)">
        <div className="field-grid">
          <NumField
            label="ID"
            unit="mm"
            value={form.dischargeDiameter_mm}
            onChange={(v) => setForm({ dischargeDiameter_mm: v })}
          />
          <NumField
            label="Length"
            unit="m"
            value={form.dischargeLength_m}
            onChange={(v) => setForm({ dischargeLength_m: v })}
          />
          <NumField
            label="Roughness"
            unit="mm"
            value={form.dischargeRoughness_mm}
            step={0.001}
            onChange={(v) => setForm({ dischargeRoughness_mm: v })}
          />
          <NumField
            label="Sum of K (fittings)"
            value={form.dischargeFittingsK}
            onChange={(v) => setForm({ dischargeFittingsK: v })}
          />
          <NumField
            label="Elevation rise"
            unit="m"
            value={form.dischargeElevRise_m}
            onChange={(v) => setForm({ dischargeElevRise_m: v })}
          />
          <NumField
            label="Terminal backpressure"
            unit="barg"
            value={form.dischargeBackPressure_barg}
            onChange={(v) => setForm({ dischargeBackPressure_barg: v })}
            title="Superimposed backpressure at the flare header or atmosphere (0 = atmospheric)"
          />
        </div>
      </Card>

      <Card title="Simulation">
        <div className="field-grid">
          <NumField
            label="Duration"
            unit="min"
            value={form.totalTime_min}
            onChange={(v) => setForm({ totalTime_min: v })}
          />
          <NumField
            label="Time step"
            unit="s"
            value={form.dt_s}
            step={0.05}
            onChange={(v) => setForm({ dt_s: v })}
          />
          <NumField
            label="Ambient pressure"
            unit="bar abs"
            value={form.atmPressure_bar}
            step={0.001}
            onChange={(v) => setForm({ atmPressure_bar: v })}
          />
          <NumField
            label="Gas viscosity"
            unit="cP"
            value={form.muGas_cP}
            step={0.001}
            onChange={(v) => setForm({ muGas_cP: v })}
          />
        </div>
      </Card>

      <button className="primary" onClick={onRun} disabled={running} type="button">
        {running ? 'Running…' : 'Run Simulation'}
      </button>
    </div>
  );
}
