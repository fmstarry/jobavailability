import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from 'recharts';
import type { TimeStepResult } from '../physics/simulate';

function downsample(results: TimeStepResult[], maxPoints = 1500) {
  const step = Math.max(1, Math.floor(results.length / maxPoints));
  return results.filter((_, i) => i % step === 0);
}

export function TimeSeriesCharts(props: { results: TimeStepResult[]; setPressureBarg: number }) {
  const { results, setPressureBarg } = props;
  const data = downsample(results).map((r) => ({
    tmin: r.t / 60,
    P: r.P_gauge / 1e5,
    T: r.T - 273.15,
    mdot: r.mdot,
    liquidPct: r.liquidVolFrac * 100,
    inletPct: r.inletDpFrac * 100,
    backP: r.builtUpBackPressure_gauge / 1e5,
    heat: r.fireHeatKW,
    valveOpen: r.valveOpen ? 1 : 0,
    exitMach: r.dischargeExitMach,
    inletMach: r.dischargeInletMach,
  }));

  return (
    <>
      <div className="card chart-card">
        <h3>Vessel Pressure vs Time</h3>
        <p className="desc">Dashed line = PSV set pressure.</p>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} label={{ value: 'time (min)', position: 'insideBottom', offset: -4, fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit=" barg" width={70} />
            <Tooltip formatter={(v) => Number(v).toFixed(2)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <ReferenceLine y={setPressureBarg} stroke="#d1242f" strokeDasharray="4 4" label={{ value: 'Pset', fontSize: 10 }} />
            <Line type="monotone" dataKey="P" stroke="#1f6feb" dot={false} isAnimationActive={false} name="Pressure (barg)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card chart-card">
        <h3>Vessel Temperature & Fire Heat Input vs Time</h3>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} />
            <YAxis yAxisId="t" tick={{ fontSize: 11 }} unit=" degC" width={70} />
            <YAxis yAxisId="q" orientation="right" tick={{ fontSize: 11 }} unit=" kW" width={70} />
            <Tooltip formatter={(v) => Number(v).toFixed(2)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line yAxisId="t" type="monotone" dataKey="T" stroke="#d1242f" dot={false} isAnimationActive={false} name="Temperature (degC)" />
            <Line yAxisId="q" type="monotone" dataKey="heat" stroke="#e3b341" dot={false} isAnimationActive={false} name="Heat input (kW)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card chart-card">
        <h3>PSV Relief Mass Flow vs Time</h3>
        <p className="desc">Flow through the orifice; zero while the valve is closed.</p>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit=" kg/s" width={70} />
            <Tooltip formatter={(v) => Number(v).toFixed(2)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <Line type="stepAfter" dataKey="mdot" stroke="#1a7f37" dot={false} isAnimationActive={false} name="Mass flow (kg/s)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card chart-card">
        <h3>Liquid Fill vs Time</h3>
        <p className="desc">Volume fraction of the vessel occupied by liquid (thermal expansion, then vaporisation/relief).</p>
        <ResponsiveContainer width="100%" height={180}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit=" %" width={70} domain={[0, 100]} />
            <Tooltip formatter={(v) => Number(v).toFixed(1)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <Line type="monotone" dataKey="liquidPct" stroke="#9a6700" dot={false} isAnimationActive={false} name="Liquid fill (%)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card chart-card">
        <h3>Inlet Pressure Drop (% of set pressure)</h3>
        <p className="desc">API 520/521 recommend staying at or below the 3% guideline (red dashed line).</p>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit="%" width={70} />
            <Tooltip formatter={(v) => Number(v).toFixed(2)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <ReferenceLine y={3} stroke="#d1242f" strokeDasharray="4 4" label={{ value: '3%', fontSize: 10 }} />
            <Line type="monotone" dataKey="inletPct" stroke="#1f6feb" dot={false} isAnimationActive={false} name="Inlet dP (%)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card chart-card">
        <h3>Discharge Piping Built-Up Backpressure vs Time</h3>
        <p className="desc">Pressure at the PSV outlet flange produced by flow through the discharge line.</p>
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit=" barg" width={70} />
            <Tooltip formatter={(v) => Number(v).toFixed(2)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <Line type="monotone" dataKey="backP" stroke="#8250df" dot={false} isAnimationActive={false} name="Built-up backpressure (barg)" />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="card chart-card">
        <h3>Discharge Piping Mach Number vs Time</h3>
        <p className="desc">
          Isothermal compressible flow (Worley-recommended for high-Mach lines). Red dashed line
          = 0.75 discharge Mach limit (KS-PR-DEG-0140 5.4.3.3/5.4.3.4).
        </p>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
            <CartesianGrid strokeOpacity={0.3} />
            <XAxis dataKey="tmin" tick={{ fontSize: 11 }} />
            <YAxis
              tick={{ fontSize: 11 }}
              width={70}
              domain={[0, (max: number) => Math.max(1, max * 1.1)]}
              tickFormatter={(v) => Number(v).toFixed(2)}
            />
            <Tooltip formatter={(v) => Number(v).toFixed(3)} labelFormatter={(v) => `t=${Number(v).toFixed(2)} min`} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <ReferenceLine y={0.75} stroke="#d1242f" strokeDasharray="4 4" label={{ value: '0.75', fontSize: 10 }} />
            <Line type="monotone" dataKey="exitMach" stroke="#8250df" dot={false} isAnimationActive={false} name="Exit Mach" />
            <Line type="monotone" dataKey="inletMach" stroke="#1f6feb" dot={false} isAnimationActive={false} name="Pipe inlet Mach" />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
