// Dashboard panels — refined v2 ----------------------------------------------

const { useState: useStatePanels } = React;

const initials = (name) => name.split(' ').map(n => n[0]).slice(0,2).join('');
const AVATAR_COLORS = ['#6366F1','#14B8A6','#F59E0B','#EC4899','#0EA5E9','#84CC16','#A855F7','#F43F5E','#10B981','#3B82F6'];
const FLAG_COLORS = {
  'United States': '#3B82F6', 'Canada': '#DC2D4A', 'United Kingdom': '#1E40AF',
  'Germany': '#0E1525', 'France': '#6366F1', 'Australia': '#0EA5E9',
};
const flagFor = (n) => ({
  'United States': 'US', 'Canada': 'CA', 'United Kingdom': 'UK',
  'Germany': 'DE', 'France': 'FR', 'Australia': 'AU',
}[n] || n.slice(0,2).toUpperCase());

// ----- Sales / Profit Trend --------------------------------------------------
const SalesProfitTrend = () => {
  const [view, setView] = useStatePanels('monthly');
  return (
    <div className="card col-8 rise rise-1">
      <div className="card-head">
        <div>
          <h3 className="card-title">Sales, Cost & Profit</h3>
          <p className="card-sub">Rolling 24 months · all territories</p>
        </div>
        <div className="seg-toggle">
          {['monthly','quarterly','yearly'].map(v => (
            <button key={v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <div className="card-body">
        <SalesProfitChart data={TREND} view={view}/>
        <div className="legend" style={{marginTop: 4}}>
          <span className="legend-item"><span className="legend-dot" style={{background:'#6366F1'}}/>Sales</span>
          <span className="legend-item"><span className="legend-dot" style={{background:'#14B8A6'}}/>Profit</span>
          <span className="legend-item"><span className="legend-dot" style={{background:'#94A3B8'}}/>Cost</span>
        </div>
      </div>
    </div>
  );
};

// ----- Customer Insights (compact, next to trend) --------------------------
const CustomerInsightsCompact = () => {
  const total = CUSTOMER_SEGMENTS.reduce((a, s) => a + s.sales, 0);
  return (
    <div className="card col-4 rise rise-2">
      <div className="card-head">
        <div>
          <h3 className="card-title">Customer Segments</h3>
          <p className="card-sub">Share of revenue</p>
        </div>
        <button className="card-act"><Icon name="menu-dots" size={14}/></button>
      </div>
      <div className="card-body" style={{display: 'flex', flexDirection: 'column', gap: 12}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 14}}>
          <div className="donut-wrap">
            <DonutChart segments={CUSTOMER_SEGMENTS} size={140} thickness={16}/>
            <div className="donut-center">
              <div className="v">{fmtUsd(total)}</div>
              <div className="l">Total</div>
            </div>
          </div>
          <div className="segment-list">
            {CUSTOMER_SEGMENTS.map((s, i) => (
              <div className="segment-row" key={s.name}>
                <span className="seg-dot" style={{background: DONUT_COLORS[i]}}/>
                <span className="seg-name">{s.name}</span>
                <span className="seg-share">{s.share}%</span>
              </div>
            ))}
          </div>
        </div>
        <div className="cust-stat-grid">
          <div className="cust-stat"><div className="l">Active customers</div><div className="v">18,420</div><div className="d">+6.2%</div></div>
          <div className="cust-stat"><div className="l">Repeat rate</div><div className="v">62.8%</div><div className="d">+3.4 pts</div></div>
        </div>
      </div>
    </div>
  );
};

// ----- Regional Performance --------------------------------------------------
const RegionalPanel = ({ span = 'col-6' }) => {
  const max = Math.max(...REGIONS.map(r => r.sales));
  return (
    <div className={`card ${span} rise rise-3`}>
      <div className="card-head">
        <div>
          <h3 className="card-title">Regional Performance</h3>
          <p className="card-sub">Sales · margin · YoY</p>
        </div>
        <button className="btn-link">View map<Icon name="arrow-right" size={11}/></button>
      </div>
      <div className="row-table">
        <div className="tr head region-tr">
          <span>Region</span><span>Sales</span><span>Margin</span><span style={{textAlign:'right'}}>YoY</span>
        </div>
        {REGIONS.map((r, i) => (
          <div className="tr region-tr" key={r.name + r.territory}>
            <div className="region-name">
              <div className="region-flag" style={{background: FLAG_COLORS[r.name] || '#6366F1'}}>{flagFor(r.name)}</div>
              <div className="region-meta">
                <b>{r.name}</b>
                <span>{r.territory}</span>
              </div>
            </div>
            <div className="region-bar-wrap">
              <span className="v">{fmtUsd(r.sales)}</span>
              <div className="region-bar"><span style={{width: `${(r.sales/max)*100}%`, background: '#6366F1'}}/></div>
            </div>
            <div className="region-bar-wrap">
              <span className="v">{fmtPct(r.margin)}</span>
              <div className="region-bar"><span style={{width: `${(r.margin/60)*100}%`, background: '#14B8A6'}}/></div>
            </div>
            <div className="region-yoy" style={{color: r.yoy >= 0 ? 'var(--pos)' : 'var(--neg)'}}>
              {fmtDelta(r.yoy)}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ----- Product Category ------------------------------------------------------
const ProductCategoryPanel = ({ span = 'col-6' }) => {
  const [mode, setMode] = useStatePanels('sales');
  return (
    <div className={`card ${span} rise rise-4`}>
      <div className="card-head">
        <div>
          <h3 className="card-title">Product Categories</h3>
          <p className="card-sub">Margin chips show profitability</p>
        </div>
        <div className="seg-toggle">
          {[['sales','Sales'],['profit','Profit'],['units','Units']].map(([v,l]) => (
            <button key={v} className={mode === v ? 'active' : ''} onClick={() => setMode(v)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="card-body">
        <ProductCategoryChart data={CATEGORIES} mode={mode}/>
      </div>
    </div>
  );
};

// ----- Salesperson Leaderboard -----------------------------------------------
const SalespersonLeaderboard = ({ span = 'col-7', limit = 8 }) => {
  const sorted = [...SALESPEOPLE].sort((a,b) => b.sales - a.sales).slice(0, limit);
  return (
    <div className={`card ${span} rise rise-5`}>
      <div className="card-head">
        <div>
          <h3 className="card-title">Top Salespeople</h3>
          <p className="card-sub">By gross sales · vs. quarterly target</p>
        </div>
        <button className="btn-link">See all<Icon name="arrow-right" size={11}/></button>
      </div>
      <div className="row-table">
        <div className="tr head leader-tr">
          <span/><span>Rep</span><span>Sales</span><span>Margin</span><span>Target</span><span style={{textAlign:'right'}}>Trend</span>
        </div>
        {sorted.map((p, i) => (
          <div className="tr leader-tr" key={p.name}>
            <div className={`leader-rank ${i===0?'top1':i===1?'top2':i===2?'top3':''}`}>{i+1}</div>
            <div className="leader-person">
              <div className="leader-avatar" style={{background: AVATAR_COLORS[i % AVATAR_COLORS.length]}}>{initials(p.name)}</div>
              <div>
                <div className="leader-name">{p.name}</div>
                <div className="leader-territory">{p.territory}</div>
              </div>
            </div>
            <div className="leader-num">{fmtUsd(p.sales)}</div>
            <div className="leader-num">{fmtPct(p.margin)}</div>
            <div className="leader-target">
              <div className="leader-target-bar">
                <span style={{
                  width: `${Math.min(p.target, 100)}%`,
                  background: p.target >= 100 ? '#0E9F6E' : p.target >= 85 ? '#6366F1' : '#F59E0B'
                }}/>
              </div>
              <span className="leader-target-num">{p.target}% of target</span>
            </div>
            <div className="leader-trend" style={{color: p.trend >= 0 ? 'var(--pos)' : 'var(--neg)'}}>
              <Icon name={p.trend >= 0 ? 'arrow-up' : 'arrow-down'} size={10} strokeWidth={2.6}/>
              {Math.abs(p.trend).toFixed(1)}%
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ----- Profitability Matrix --------------------------------------------------
const ProfitabilityMatrix = ({ span = 'col-5' }) => {
  const cats = ['Bikes','Components','Clothing','Accessories'];
  const min = 30, max = 60;
  const heatBg = (v) => {
    const t = Math.max(0, Math.min(1, (v - min) / (max - min)));
    // Indigo at low, teal at high (cohesive single hue ramp)
    const a = 0.08 + t * 0.30;
    return `rgba(20, 184, 166, ${a.toFixed(3)})`;
  };
  const heatColor = (v) => v >= 50 ? '#0F766E' : v >= 42 ? '#0E1525' : '#5E6677';
  return (
    <div className={`card ${span} rise rise-6`}>
      <div className="card-head">
        <div>
          <h3 className="card-title">Profitability Matrix</h3>
          <p className="card-sub">Gross margin by region × category</p>
        </div>
      </div>
      <div className="card-body" style={{paddingTop: 0}}>
        <table className="matrix-table">
          <thead>
            <tr><th>Region</th>{cats.map(c => <th key={c}>{c}</th>)}<th>Avg.</th></tr>
          </thead>
          <tbody>
            {MATRIX.map(row => {
              const avg = cats.reduce((a, c) => a + row[c], 0) / cats.length;
              return (
                <tr key={row.region}>
                  <td>{row.region}</td>
                  {cats.map(c => (
                    <td key={c} className="matrix-cell">
                      <span className="heat" style={{background: heatBg(row[c]), color: heatColor(row[c])}}>{fmtPct(row[c])}</span>
                    </td>
                  ))}
                  <td className="matrix-cell"><span className="heat" style={{background: 'transparent', color: 'var(--ink-1)', fontWeight: 700}}>{fmtPct(avg)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ----- Executive Insights Strip ---------------------------------------------
const ExecutiveInsightStrip = () => (
  <div className="insights-strip">
    <div className="insights-head">
      <div className="ti">
        <div className="icon-wrap"><Icon name="sparkle" size={14} strokeWidth={2}/></div>
        <div>
          <h3>Executive Insights</h3>
          <span>5 observations · refreshed 6 min ago</span>
        </div>
      </div>
      <div className="insight-pill"><span className="live-dot"/> Auto-summary</div>
    </div>
    <div className="insights-grid">
      {INSIGHTS.map((ins, i) => (
        <div key={i} className={`insight-card ${ins.kind}`}>
          <span className="insight-tag">
            <Icon name={ins.kind === 'warning' ? 'arrow-down' : ins.kind === 'positive' ? 'arrow-up' : 'spark'} size={9} strokeWidth={2.6}/>
            {ins.kind === 'warning' ? 'Watch' : ins.kind === 'positive' ? 'Positive' : 'Note'}
          </span>
          <h5>{ins.title}</h5>
          <p>{ins.body}</p>
          <div className="insight-foot">
            <span className="stamp">{[88, 92, 76, 81, 84][i]}% confidence</span>
            <button className="more">Open →</button>
          </div>
        </div>
      ))}
    </div>
  </div>
);

// ----- Page: Regional --------------------------------------------------------
const RegionalPage = () => (
  <div className="dash-grid">
    <RegionalPanel span="col-7"/>
    <ProfitabilityMatrix span="col-5"/>
    <ProductCategoryPanel span="col-12"/>
  </div>
);

// ----- Page: Product --------------------------------------------------------
const ProductPage = () => (
  <div className="dash-grid">
    <ProductCategoryPanel span="col-8"/>
    <CustomerInsightsCompact/>
    <ProfitabilityMatrix span="col-12"/>
  </div>
);

// ----- Page: Salesperson ----------------------------------------------------
const SalespersonPage = () => (
  <div className="dash-grid">
    <SalespersonLeaderboard span="col-12" limit={10}/>
  </div>
);

// ----- Page: Segments -------------------------------------------------------
const SegmentsPage = () => (
  <div className="dash-grid">
    <CustomerInsightsCompact/>
    <RegionalPanel span="col-8"/>
  </div>
);

// ----- Page: Profitability --------------------------------------------------
const ProfitabilityPage = () => (
  <div className="dash-grid">
    <ProfitabilityMatrix span="col-7"/>
    <ProductCategoryPanel span="col-5"/>
    <SalesProfitTrend/>
    <CustomerInsightsCompact/>
  </div>
);

// ----- Page: Forecast -------------------------------------------------------
const ForecastPage = () => (
  <div className="dash-grid">
    <div className="col-12">
      <div className="placeholder-card">
        <h3>Forecast Lab is in beta</h3>
        <p>Scenario planning, demand modeling, and salesforce capacity simulation will land here next sprint.</p>
      </div>
    </div>
    <SalesProfitTrend/>
    <RegionalPanel span="col-4"/>
  </div>
);

Object.assign(window, {
  SalesProfitTrend, RegionalPanel, ProductCategoryPanel,
  SalespersonLeaderboard, ProfitabilityMatrix,
  CustomerInsightsCompact, ExecutiveInsightStrip,
  RegionalPage, ProductPage, SalespersonPage, SegmentsPage, ProfitabilityPage, ForecastPage,
});
