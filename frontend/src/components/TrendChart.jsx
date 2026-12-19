import { useState } from 'react';
import { formatDate } from '../utils/dates';
import './TrendChart.css';

const WIDTH = 640;
const HEIGHT = 220;
const PAD = { top: 16, right: 20, bottom: 28, left: 52 };

// eslint-disable-next-line react-refresh/only-export-components
export const rangeText = ({ low, high }) =>
  low !== null && high !== null ? `${low} to ${high}` : high !== null ? `up to ${high}` : low !== null ? `${low} or more` : '';

// Round steps for the axis: 1, 2 or 5 times a power of ten.
const ticks = (min, max) => {
  const rough = (max - min) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough);
  const list = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step / 1e6; t += step) list.push(Number(t.toPrecision(10)));
  return list;
};

/** One lab value over time, with the normal range of the latest report shaded behind it. */
const TrendChart = ({ test, unit, results }) => {
  const [active, setActive] = useState(null);
  const { low, high } = results.at(-1);
  const times = results.map((r) => Date.parse(r.date));
  const values = [...results.map((r) => r.value), low, high].filter((v) => v !== null);
  const spread = Math.max(...values) - Math.min(...values) || Math.abs(values[0]) || 1;
  const min = Math.max(0, Math.min(...values) - spread * 0.1);
  const max = Math.max(...values) + spread * 0.1;
  const [first, last] = [times[0], times.at(-1)];

  const x = (t) => PAD.left + (last === first ? 0.5 : (t - first) / (last - first)) * (WIDTH - PAD.left - PAD.right);
  const y = (v) => PAD.top + (1 - (v - min) / (max - min)) * (HEIGHT - PAD.top - PAD.bottom);
  const points = results.map((r, i) => ({ ...r, cx: x(times[i]), cy: y(r.value) }));
  const top = y(high ?? max);
  const bottom = y(low ?? min);
  const shown = active === null ? null : points[active];

  const moveTo = (e) => {
    const box = e.currentTarget.getBoundingClientRect();
    const at = ((e.clientX - box.left) / box.width) * WIDTH;
    const distances = points.map((p) => Math.abs(p.cx - at));
    setActive(distances.indexOf(Math.min(...distances)));
  };

  return (
    <figure className="trend">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${test} over time. The table below has every value.`}
        onPointerMove={moveTo}
        onPointerDown={moveTo}
        onPointerLeave={() => setActive(null)}
      >
        {(low !== null || high !== null) && (
          <rect className="trend-range" x={PAD.left} y={top} width={WIDTH - PAD.left - PAD.right} height={Math.max(0, bottom - top)} />
        )}
        {ticks(min, max).map((t) => (
          <g key={t}>
            <line className="trend-grid" x1={PAD.left} x2={WIDTH - PAD.right} y1={y(t)} y2={y(t)} />
            <text x={PAD.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle">{t}</text>
          </g>
        ))}
        <text x={points[0].cx} y={HEIGHT - 8} textAnchor={points.length > 1 ? 'start' : 'middle'}>{formatDate(results[0].date)}</text>
        {points.length > 1 && <text x={points.at(-1).cx} y={HEIGHT - 8} textAnchor="end">{formatDate(results.at(-1).date)}</text>}
        {shown && <line className="trend-cursor" x1={shown.cx} x2={shown.cx} y1={PAD.top} y2={HEIGHT - PAD.bottom} />}
        <polyline className="trend-line" points={points.map((p) => `${p.cx},${p.cy}`).join(' ')} />
        {points.map((p, i) => (
          <circle key={i} className="trend-point" cx={p.cx} cy={p.cy} r={i === active ? 7 : 5} />
        ))}
      </svg>
      <figcaption>
        {shown ? (
          <><strong>{shown.value} {unit}</strong> on {formatDate(shown.date)}{shown.abnormal && ', outside that report’s normal range'}</>
        ) : (
          rangeText({ low, high }) && <>Shaded: normal range on the latest report, {rangeText({ low, high })} {unit}</>
        )}
        {'\u00a0'}
      </figcaption>
    </figure>
  );
};

export default TrendChart;
