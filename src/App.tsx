import { useMemo, useState } from 'react';
import { InputsPanel } from './components/InputsPanel';
import { SummaryPanel } from './components/SummaryPanel';
import { TimeSeriesCharts } from './components/TimeSeriesCharts';
import { PhaseDiagram } from './components/PhaseDiagram';
import { PROPANE_FIRE_PRESET, toSimulationInputs, orificeArea_m2, type FormState } from './formTypes';
import { runSimulation, type TimeStepResult } from './physics/simulate';
import { getFluid } from './physics/fluidDb';

function App() {
  const [form, setFormState] = useState<FormState>(PROPANE_FIRE_PRESET);
  const [results, setResults] = useState<TimeStepResult[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [runMeta, setRunMeta] = useState<{ ms: number; steps: number } | null>(null);

  const setForm = (patch: Partial<FormState>) => setFormState((f) => ({ ...f, ...patch }));

  const fluid = useMemo(() => getFluid(form.fluidId), [form.fluidId]);
  const simInputs = useMemo(() => toSimulationInputs(form), [form]);

  const handleRun = () => {
    setRunning(true);
    setError(null);
    setTimeout(() => {
      try {
        const inputs = simInputs;
        const t0 = performance.now();
        const res = runSimulation(inputs);
        setResults(res);
        setRunMeta({ ms: performance.now() - t0, steps: res.length });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setResults([]);
      } finally {
        setRunning(false);
      }
    }, 10);
  };

  const handlePreset = () => {
    setFormState(PROPANE_FIRE_PRESET);
    setResults([]);
  };

  return (
    <div className="app-shell">
      <header className="header">
        <div>
          <h1>PSV Dynamic Sizing Modeller</h1>
          <p>
            Vessel + PSV + inlet/outlet piping transient relief model (PR-EOS real-gas
            thermodynamics, API 520/521-based sizing)
          </p>
        </div>
        {runMeta && (
          <p style={{ fontSize: 11, color: 'var(--text-dim)' }}>
            {runMeta.steps} steps in {runMeta.ms.toFixed(0)} ms
          </p>
        )}
      </header>

      <div className="inputs-col">
        <InputsPanel form={form} setForm={setForm} onRun={handleRun} onPreset={handlePreset} running={running} />
      </div>

      <div className="results-col">
        {error && (
          <div className="status-banner" style={{ background: 'var(--danger-bg)', color: 'var(--danger)' }}>
            {error}
          </div>
        )}

        {results.length === 0 && !error ? (
          <div className="empty-state">
            Configure the fluid, vessel, scenario, PSV and piping on the left, then click{' '}
            <strong>Run Simulation</strong>.
            <br />
            Try the propane fire-case preset to see thermal expansion → liquid-full pressure
            spike → PSV relief, with the vessel path crossing into supercritical territory.
          </div>
        ) : (
          <>
            <SummaryPanel
              results={results}
              fluid={fluid}
              atmPressure={form.atmPressure_bar * 1e5}
              selectedOrificeArea_m2={orificeArea_m2(form)}
              valve={simInputs.valve}
              setPressureBarg={form.setPressure_barg}
              inletPipe={simInputs.inletPipe}
              muGas={form.muGas_cP * 1e-3}
              onApplyOrifice={(letter) => setForm({ orificeLetter: letter })}
            />
            <PhaseDiagram fluid={fluid} results={results} setPressureBarg={form.setPressure_barg} />
            <TimeSeriesCharts results={results} setPressureBarg={form.setPressure_barg} />
          </>
        )}
      </div>
    </div>
  );
}

export default App;
