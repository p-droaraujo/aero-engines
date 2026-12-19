import { FlightCharts } from './FlightCharts';
import { SweepCharts } from './SweepChart';
import { TsChart } from './TsChart';

/** Every chart of the engine screen, in one chunk of its own: it loads beside the 3D scene, after the first paint. */
export default function Charts({ kind }: { kind: string }) {
  return kind === 'ts' ? <TsChart /> : kind === 'flight' ? <FlightCharts /> : <SweepCharts />;
}
