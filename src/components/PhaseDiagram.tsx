import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Scatter,
  ReferenceDot,
} from 'recharts';
import type { Fluid } from '../physics/fluidDb';
import { satPressure } from '../physics/saturation';
import type { TimeStepResult } from '../physics/simulate';

export function PhaseDiagram(props: { fluid: Fluid; results: TimeStepResult[]; setPressureBarg: number }) {
  const { fluid, results, setPressureBarg } = props;

  const domeData: { T: number; P: number }[] = [];
  const nPts = 60;
  for (let i = 1; i < nPts; i++) {
    const Tr = 0.5 + (i / nPts) * 0.4995;
    const T = Tr * fluid.Tc;
    domeData.push({ T: T - 273.15, P: satPressure(T, fluid) / 1e5 });
  }

  const trajectory = results
    .filter((_, i) => i % Math.max(1, Math.floor(results.length / 800)) === 0)
    .map((r) => ({ T: r.T - 273.15, P: (r.P_gauge + 101325) / 1e5 }));

  return (
    <div className="card chart-card">
      <h3>Vessel P-T Trajectory vs Saturation Curve</h3>
      <p className="desc">
        Saturation dome (bubble/dew line) up to the critical point, with the simulated vessel
        path overlaid. Points above/right of the critical point (red dot) are supercritical.
      </p>
      <ResponsiveContainer width="100%" height={320}>
        <ComposedChart margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
          <CartesianGrid strokeOpacity={0.3} />
          <XAxis
            dataKey="T"
            type="number"
            domain={['dataMin', 'dataMax']}
            unit="degC"
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => Number(v).toFixed(0)}
            label={{ value: 'Temperature (degC)', position: 'insideBottom', offset: -4, fontSize: 11 }}
          />
          <YAxis
            dataKey="P"
            type="number"
            unit="bara"
            tick={{ fontSize: 11 }}
            tickFormatter={(v) => Number(v).toFixed(0)}
            label={{ value: 'Pressure (bara)', angle: -90, position: 'insideLeft', fontSize: 11 }}
          />
          <Tooltip formatter={(v) => Number(v).toFixed(2)} />
          <Line
            data={domeData}
            dataKey="P"
            stroke="#9aa4b2"
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
            name="Saturation curve"
          />
          <ReferenceDot
            x={fluid.Tc - 273.15}
            y={fluid.Pc / 1e5}
            r={5}
            fill="#d1242f"
            stroke="none"
            label={{ value: 'Critical point', fontSize: 10, position: 'top' }}
          />
          {trajectory.length > 0 && (
            <Scatter data={trajectory} dataKey="P" fill="#1f6feb" line shape="circle" r={1.4} name="Vessel path" />
          )}
          <ReferenceDot
            x={trajectory[0]?.T}
            y={trajectory[0]?.P}
            r={4}
            fill="#1a7f37"
            stroke="none"
            label={{ value: 'Start', fontSize: 10, position: 'left' }}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <p className="hint">PSV set pressure: {setPressureBarg} barg shown on the pressure-time chart below.</p>
    </div>
  );
}
