// Charts — refined v2: muted, neutral, single-accent palette ----------------

const { useState, useRef, useEffect, useMemo } = React;

// ----- Sparkline -------------------------------------------------------------
const Sparkline = ({ data, gradId, stroke = '#6366F1', height = 32 }) => {
  const w = 140, h = height, pad = 3;
  const min = Math.min(...data), max = Math.max(...data);
  const range = max - min || 1;
  const pts = data.map((v, i) => {
    const x = pad + (i / (data.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (v - min) / range) * (h - pad * 2);
    return [x, y];
  });
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const area = `${line} L ${pts[pts.length-1][0].toFixed(1)} ${h-pad} L ${pad} ${h-pad} Z`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" style={{width:'100%', height: '100%'}}>
      <defs>
        <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={stroke} stopOpacity="0.18"/>
          <stop offset="100%" stopColor={stroke} stopOpacity="0"/>
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradId})`}/>
      <path d={line} fill="none" stroke={stroke} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
};

// ----- Sales / Cost / Profit area chart --------------------------------------
const SalesProfitChart = ({ data, view = 'monthly' }) => {
  const wrapRef = useRef(null);
  const [box, setBox] = useState({ w: 800, h: 280 });
  const [hover, setHover] = useState(null);

  useEffect(() => {
    if (!wrapRef.current) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  const { w, h } = box;
  const pad = { l: 48, r: 14, t: 12, b: 24 };
  const innerW = Math.max(0, w - pad.l - pad.r);
  const innerH = Math.max(0, h - pad.t - pad.b);

  const points = useMemo(() => {
    if (view === 'monthly') return data;
    if (view === 'quarterly') {
      const out = [];
      for (let i = 0; i < data.length; i += 3) {
        const chunk = data.slice(i, i + 3);
        const q = Math.floor((i % 12) / 3) + 1;
        const y = chunk[0].year;
        out.push({
          label: `Q${q} '${String(y).slice(2)}`,
          sales: chunk.reduce((a, b) => a + b.sales, 0),
          cost:  chunk.reduce((a, b) => a + b.cost,  0),
          profit:chunk.reduce((a, b) => a + b.profit,0),
        });
      }
      return out;
    }
    const byYear = {};
    data.forEach(d => {
      byYear[d.year] = byYear[d.year] || { label: String(d.year), sales: 0, cost: 0, profit: 0 };
      byYear[d.year].sales += d.sales; byYear[d.year].cost += d.cost; byYear[d.year].profit += d.profit;
    });
    return Object.values(byYear);
  }, [data, view]);

  const max = Math.max(...points.map(p => p.sales)) * 1.1;
  const xFor = i => pad.l + (i / Math.max(points.length - 1, 1)) * innerW;
  const yFor = v => pad.t + (1 - v / max) * innerH;
  const path = (key) => points.map((p, i) => `${i ? 'L' : 'M'}${xFor(i).toFixed(1)} ${yFor(p[key]).toFixed(1)}`).join(' ');
  const area = (key) => `${path(key)} L ${xFor(points.length-1).toFixed(1)} ${pad.t + innerH} L ${pad.l} ${pad.t + innerH} Z`;

  const ticks = useMemo(() => {
    const arr = []; const step = Math.ceil(max / 4 / 1e6) * 1e6;
    for (let v = 0; v <= max; v += step) arr.push(v);
    return arr;
  }, [max]);

  const handleMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const ratio = (x - pad.l) / innerW;
    const idx = Math.round(ratio * (points.length - 1));
    if (idx >= 0 && idx < points.length) setHover({ idx, x: xFor(idx), clientX: e.clientX - rect.left, clientY: e.clientY - rect.top });
  };

  return (
    <div ref={wrapRef} className="chart-wrap" style={{height: 240}}>
      {w > 0 && (
        <svg className="chart-svg" viewBox={`0 0 ${w} ${h}`} onMouseMove={handleMove} onMouseLeave={() => setHover(null)}>
          <defs>
            <linearGradient id="sales-grad" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#6366F1" stopOpacity="0.16"/>
              <stop offset="100%" stopColor="#6366F1" stopOpacity="0"/>
            </linearGradient>
          </defs>

          {ticks.map(t => (
            <g key={t}>
              <line className="gridline" x1={pad.l} x2={w-pad.r} y1={yFor(t)} y2={yFor(t)} strokeDasharray="2 4"/>
              <text className="axis-tick" x={pad.l - 8} y={yFor(t)} textAnchor="end" dominantBaseline="middle">
                {fmtUsd(t)}
              </text>
            </g>
          ))}

          <path d={area('sales')} fill="url(#sales-grad)"/>
          <path d={path('sales')}  fill="none" stroke="#6366F1" strokeWidth="2" strokeLinecap="round"/>
          <path d={path('profit')} fill="none" stroke="#14B8A6" strokeWidth="1.6" strokeLinecap="round"/>
          <path d={path('cost')}   fill="none" stroke="#94A3B8" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="3 3"/>

          {points.map((p, i) => {
            const stride = points.length > 18 ? 3 : (points.length > 8 ? 2 : 1);
            if (i % stride !== 0 && i !== points.length - 1) return null;
            return (<text key={i} className="axis-tick" x={xFor(i)} y={h - 6} textAnchor="middle">{p.label}</text>);
          })}

          {hover && (
            <g>
              <line x1={hover.x} x2={hover.x} y1={pad.t} y2={pad.t + innerH} stroke="rgba(15,23,42,0.16)" strokeDasharray="2 3"/>
              {['sales','profit','cost'].map((k) => (
                <circle key={k} cx={hover.x} cy={yFor(points[hover.idx][k])} r="3.5" fill="white" stroke={k==='sales'?'#6366F1':k==='profit'?'#14B8A6':'#94A3B8'} strokeWidth="1.8"/>
              ))}
            </g>
          )}
        </svg>
      )}

      {hover && points[hover.idx] && (
        <div className="chart-tooltip" style={{
          left: Math.min(hover.clientX + 12, (wrapRef.current?.offsetWidth || 0) - 180),
          top: Math.max(hover.clientY - 50, 4),
        }}>
          <h6>{points[hover.idx].label}</h6>
          <div className="tt-row"><span className="lbl"><span className="swatch" style={{background:'#6366F1'}}/>Sales</span><span className="val">{fmtUsd(points[hover.idx].sales)}</span></div>
          <div className="tt-row"><span className="lbl"><span className="swatch" style={{background:'#14B8A6'}}/>Profit</span><span className="val">{fmtUsd(points[hover.idx].profit)}</span></div>
          <div className="tt-row"><span className="lbl"><span className="swatch" style={{background:'#94A3B8'}}/>Cost</span><span className="val">{fmtUsd(points[hover.idx].cost)}</span></div>
        </div>
      )}
    </div>
  );
};

// ----- Product Category bar chart -------------------------------------------
const ProductCategoryChart = ({ data, mode = 'sales' }) => {
  const wrapRef = useRef(null);
  const [box, setBox] = useState({ w: 600, h: 220 });
  const [hover, setHover] = useState(null);
  useEffect(() => {
    if (!wrapRef.current) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);
  const { w, h } = box;
  const pad = { l: 44, r: 12, t: 18, b: 26 };
  const innerW = Math.max(0, w - pad.l - pad.r);
  const innerH = Math.max(0, h - pad.t - pad.b);
  const accessor = (d) => mode === 'sales' ? d.sales : mode === 'profit' ? d.profit : d.units;
  const max = Math.max(...data.map(accessor)) * 1.18;
  const bandW = innerW / data.length;
  const barW = Math.min(48, bandW * 0.42);

  return (
    <div ref={wrapRef} className="chart-wrap" style={{height: 220}}>
      {w > 0 && (
        <svg className="chart-svg" viewBox={`0 0 ${w} ${h}`}>
          <defs>
            <linearGradient id="bar-grad" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#6366F1"/>
              <stop offset="100%" stopColor="#818CF8"/>
            </linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((r, i) => {
            const v = max * r;
            const y = pad.t + (1 - r) * innerH;
            return (
              <g key={i}>
                <line className="gridline" x1={pad.l} x2={w-pad.r} y1={y} y2={y} strokeDasharray="2 4"/>
                <text className="axis-tick" x={pad.l-8} y={y} textAnchor="end" dominantBaseline="middle">
                  {mode === 'units' ? fmtNum(v) : fmtUsd(v)}
                </text>
              </g>
            );
          })}
          {data.map((d, i) => {
            const v = accessor(d);
            const bh = (v / max) * innerH;
            const x = pad.l + bandW * i + (bandW - barW)/2;
            const y = pad.t + innerH - bh;
            const isHover = hover === i;
            return (
              <g key={d.name} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <rect x={x} y={pad.t} width={barW} height={innerH} rx="6" fill="rgba(15,23,42,0.03)"/>
                <rect x={x} y={y} width={barW} height={bh} rx="6" fill="url(#bar-grad)" opacity={isHover ? 1 : 0.92}/>
                <text className="axis-tick" x={x + barW/2} y={pad.t + innerH + 16} textAnchor="middle" fill="#5E6677" fontWeight={isHover ? 600 : 500}>
                  {d.name}
                </text>
                <text x={x + barW/2} y={y - 5} textAnchor="middle" fontSize="10" fontWeight="600" fill="#0E1525">
                  {mode === 'units' ? fmtNum(v) : fmtUsd(v)}
                </text>
              </g>
            );
          })}
        </svg>
      )}
      {hover != null && (
        <div className="chart-tooltip" style={{ left: 12, top: 12 }}>
          <h6>{data[hover].name}</h6>
          <div className="tt-row"><span className="lbl">Sales</span><span className="val">{fmtUsd(data[hover].sales)}</span></div>
          <div className="tt-row"><span className="lbl">Profit</span><span className="val">{fmtUsd(data[hover].profit)}</span></div>
          <div className="tt-row"><span className="lbl">Margin</span><span className="val">{fmtPct(data[hover].margin)}</span></div>
        </div>
      )}
    </div>
  );
};

// ----- Donut ---------------------------------------------------------------
const DonutChart = ({ segments, size = 160, thickness = 18 }) => {
  const r = size/2 - thickness/2;
  const c = 2 * Math.PI * r;
  const cx = size/2, cy = size/2;
  let acc = 0;
  const total = segments.reduce((a, s) => a + s.share, 0);
  const colors = ['#6366F1', '#14B8A6', '#F59E0B', '#EC4899'];
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--hairline)" strokeWidth={thickness}/>
      {segments.map((s, i) => {
        const dash = (s.share / total) * c;
        const offset = -((acc / total) * c);
        acc += s.share;
        return (
          <circle key={s.name} cx={cx} cy={cy} r={r} fill="none"
                  stroke={colors[i % colors.length]}
                  strokeWidth={thickness}
                  strokeLinecap="butt"
                  strokeDasharray={`${dash - 2} ${c}`}
                  strokeDashoffset={offset}
                  transform={`rotate(-90 ${cx} ${cy})`}/>
        );
      })}
    </svg>
  );
};

Object.assign(window, { Sparkline, SalesProfitChart, ProductCategoryChart, DonutChart, DONUT_COLORS: ['#6366F1', '#14B8A6', '#F59E0B', '#EC4899'] });
