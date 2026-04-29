// Sidebar / TopBar / Filters / KPIs --------------------------------------------

const { useState: useStateUI, useRef: useRefUI, useEffect: useEffectUI } = React;

// ----- Sidebar ---------------------------------------------------------------
const NAV_ITEMS = [
  { id: 'overview',     label: 'Overview',           icon: 'overview' },
  { id: 'regional',     label: 'Regional Sales',     icon: 'globe' },
  { id: 'product',      label: 'Product Performance', icon: 'box' },
  { id: 'salesperson',  label: 'Salesperson',         icon: 'people' },
  { id: 'segments',     label: 'Customer Segments',  icon: 'segments' },
  { id: 'profit',       label: 'Profitability',      icon: 'profit' },
  { id: 'forecast',     label: 'Forecasts',          icon: 'forecast', badge: 'Beta' },
];

const Sidebar = ({ active, onNav }) => (
  <aside className="sidebar">
    <div className="logo">
      <div className="logo-mark">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 20l5-14 4 9 4-9 5 14"/>
        </svg>
      </div>
      <div className="logo-text">
        <b>AdventureWorks</b>
        <span>Cycles BI</span>
      </div>
    </div>

    <div className="nav-group-label">Workspace</div>
    {NAV_ITEMS.map(item => (
      <div key={item.id}
           className={`nav-item ${active === item.id ? 'active' : ''}`}
           onClick={() => onNav(item.id)}>
        <span className="nav-icon"><Icon name={item.icon} size={15}/></span>
        {item.label}
        {item.badge && <span className="nav-badge">{item.badge}</span>}
      </div>
    ))}

    <div className="nav-group-label">Tools</div>
    <div className="nav-item"><span className="nav-icon"><Icon name="filter" size={15}/></span>Saved Views</div>
    <div className="nav-item"><span className="nav-icon"><Icon name="settings" size={15}/></span>Settings</div>

    <div className="sidebar-user">
      <div className="avatar">EM</div>
      <div className="info">
        <b>Elena Marlow</b>
        <span>VP Sales Ops</span>
      </div>
      <button className="menu-btn"><Icon name="menu-dots" size={14}/></button>
    </div>
  </aside>
);

// ----- TopBar ----------------------------------------------------------------
const PAGE_META = {
  overview:    { title: 'Executive Overview',     crumb: 'Workspace',     parent: 'Overview' },
  regional:    { title: 'Regional Sales',         crumb: 'Workspace',     parent: 'Sales' },
  product:     { title: 'Product Performance',    crumb: 'Workspace',     parent: 'Catalog' },
  salesperson: { title: 'Salesperson Analysis',   crumb: 'Workspace',     parent: 'Sales' },
  segments:    { title: 'Customer Segments',      crumb: 'Workspace',     parent: 'Customers' },
  profit:      { title: 'Profitability',          crumb: 'Workspace',     parent: 'Finance' },
  forecast:    { title: 'Forecasts',              crumb: 'Workspace',     parent: 'Planning' },
};

const TopBar = ({ active }) => {
  const meta = PAGE_META[active] || PAGE_META.overview;
  return (
    <div className="topbar">
      <div>
        <div className="crumb">
          <span>{meta.crumb}</span>
          <span className="sep">/</span>
          <span>{meta.parent}</span>
        </div>
        <h1>{meta.title}</h1>
      </div>
      <div className="topbar-spacer"/>
    </div>
  );
};

// ----- Generic dropdown chip -------------------------------------------------
const FilterChip = ({ label, value, options, onChange, icon }) => {
  const [open, setOpen] = useStateUI(false);
  const ref = useRefUI(null);
  useEffectUI(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  const isDefault = options[0] === value;
  return (
    <div ref={ref} style={{position: 'relative'}}>
      <div className={`chip ${!isDefault ? 'active' : ''}`} onClick={() => setOpen(o => !o)}>
        {icon && <Icon name={icon} size={11}/>}
        <span className="chip-label">{label}:</span>
        <span className="chip-value">{value}</span>
        <Icon name="chevron-down" size={11}/>
      </div>
      {open && (
        <div className="chip-menu">
          {options.map(opt => (
            <div key={opt}
                 className={`chip-menu-item ${opt === value ? 'selected' : ''}`}
                 onClick={() => { onChange(opt); setOpen(false); }}>
              {opt}
              {opt === value && <Icon name="check" size={11}/>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ----- Date chip — Year > Quarter > Month hierarchy --------------------------
const DateChip = ({ value, onChange }) => {
  const [open, setOpen] = useStateUI(false);
  const [year, setYear] = useStateUI(value.year);
  const [quarter, setQuarter] = useStateUI(value.quarter);
  const ref = useRefUI(null);
  useEffectUI(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  const YEARS = [2026, 2025, 2024, 2023];
  const QUARTERS = ['Q1','Q2','Q3','Q4'];
  const MONTHS_BY_Q = {
    Q1: ['Jan','Feb','Mar'], Q2: ['Apr','May','Jun'],
    Q3: ['Jul','Aug','Sep'], Q4: ['Oct','Nov','Dec'],
  };
  const display =
    value.month   ? `${value.month} ${value.year}` :
    value.quarter ? `${value.quarter} ${value.year}` :
    value.year ? `FY ${value.year}` : 'All time';
  const isDefault = !value.year;
  const select = (next) => { onChange(next); setOpen(false); };
  return (
    <div ref={ref} style={{position: 'relative'}}>
      <div className={`chip ${!isDefault ? 'active' : ''}`} onClick={() => setOpen(o => !o)}>
        <Icon name="calendar" size={11}/>
        <span className="chip-label">Date:</span>
        <span className="chip-value">{display}</span>
        <Icon name="chevron-down" size={11}/>
      </div>
      {open && (
        <div className="chip-menu chip-menu-hier">
          <div className="hier-col">
            <div className="hier-col-head">Year</div>
            <div className="chip-menu-item" onClick={() => select({ year: null, quarter: null, month: null })}>
              All time {!value.year && <Icon name="check" size={11}/>}
            </div>
            {YEARS.map(y => (
              <div key={y}
                   className={`chip-menu-item ${year === y ? 'selected' : ''}`}
                   onMouseEnter={() => { setYear(y); setQuarter(null); }}
                   onClick={() => select({ year: y, quarter: null, month: null })}>
                FY {y}
                <Icon name="chevron-right" size={11}/>
              </div>
            ))}
          </div>
          {year && (
            <div className="hier-col">
              <div className="hier-col-head">Quarter</div>
              <div className="chip-menu-item" onClick={() => select({ year, quarter: null, month: null })}>
                Full year {!value.quarter && value.year === year && <Icon name="check" size={11}/>}
              </div>
              {QUARTERS.map(q => (
                <div key={q}
                     className={`chip-menu-item ${quarter === q ? 'selected' : ''}`}
                     onMouseEnter={() => setQuarter(q)}
                     onClick={() => select({ year, quarter: q, month: null })}>
                  {q}
                  <Icon name="chevron-right" size={11}/>
                </div>
              ))}
            </div>
          )}
          {year && quarter && (
            <div className="hier-col">
              <div className="hier-col-head">Month</div>
              <div className="chip-menu-item" onClick={() => select({ year, quarter, month: null })}>
                Full quarter
              </div>
              {MONTHS_BY_Q[quarter].map(m => (
                <div key={m}
                     className={`chip-menu-item ${value.month === m && value.year === year ? 'selected' : ''}`}
                     onClick={() => select({ year, quarter, month: m })}>
                  {m} {year}
                  {value.month === m && value.year === year && <Icon name="check" size={11}/>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ----- Rep chip — list real salespeople -------------------------------------
const RepChip = ({ value, onChange }) => {
  const [open, setOpen] = useStateUI(false);
  const ref = useRefUI(null);
  useEffectUI(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);
  const PEOPLE_INITIALS = (n) => n.split(' ').map(p => p[0]).slice(0,2).join('');
  const COLORS = ['#6366F1','#14B8A6','#F59E0B','#EC4899','#0EA5E9','#84CC16','#A855F7','#F43F5E','#10B981','#3B82F6'];
  return (
    <div ref={ref} style={{position: 'relative'}}>
      <div className={`chip ${value !== 'All reps' ? 'active' : ''}`} onClick={() => setOpen(o => !o)}>
        <Icon name="people" size={11}/>
        <span className="chip-label">Rep:</span>
        <span className="chip-value">{value}</span>
        <Icon name="chevron-down" size={11}/>
      </div>
      {open && (
        <div className="chip-menu" style={{minWidth: 230, maxHeight: 320, overflowY: 'auto'}}>
          <div className={`chip-menu-item ${value === 'All reps' ? 'selected' : ''}`}
               onClick={() => { onChange('All reps'); setOpen(false); }}>
            All reps {value === 'All reps' && <Icon name="check" size={11}/>}
          </div>
          <div style={{height: 1, background: 'var(--hairline)', margin: '4px 0'}}/>
          {SALESPEOPLE.map((p, i) => (
            <div key={p.name}
                 className={`chip-menu-item ${value === p.name ? 'selected' : ''}`}
                 onClick={() => { onChange(p.name); setOpen(false); }}>
              <span style={{display: 'flex', alignItems: 'center', gap: 8, minWidth: 0}}>
                <span style={{
                  width: 20, height: 20, borderRadius: '50%',
                  background: COLORS[i % COLORS.length], color: 'white',
                  display: 'grid', placeItems: 'center', fontSize: 9, fontWeight: 600, flexShrink: 0,
                }}>{PEOPLE_INITIALS(p.name)}</span>
                <span style={{display: 'flex', flexDirection: 'column', minWidth: 0}}>
                  <span style={{fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}}>{p.name}</span>
                  <span style={{fontSize: 10, color: 'var(--ink-4)'}}>{p.territory}</span>
                </span>
              </span>
              {value === p.name && <Icon name="check" size={11}/>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const FilterRow = ({ filters, setFilters }) => {
  const opts = {
    region:       ['All regions', 'North America', 'Europe', 'Pacific'],
    territory:    ['All territories', 'Northwest', 'Southwest', 'Central', 'Northeast', 'Southeast', 'Canada', 'Europe', 'Pacific'],
    category:     ['All categories', 'Bikes', 'Components', 'Clothing', 'Accessories'],
  };
  const defaults = { date: { year: null, quarter: null, month: null }, region: opts.region[0], territory: opts.territory[0], category: opts.category[0], salesperson: 'All reps' };
  const reset = () => setFilters(defaults);
  const dirty = filters.date.year || filters.region !== opts.region[0] || filters.territory !== opts.territory[0] || filters.category !== opts.category[0] || filters.salesperson !== 'All reps';
  return (
    <div className="chip-row">
      <DateChip value={filters.date} onChange={v => setFilters({...filters, date: v})}/>
      <FilterChip icon="globe"  label="Region"    value={filters.region}    options={opts.region}    onChange={v => setFilters({...filters, region: v})}/>
      <FilterChip icon="filter" label="Territory" value={filters.territory} options={opts.territory} onChange={v => setFilters({...filters, territory: v})}/>
      <FilterChip icon="box"    label="Category"  value={filters.category}  options={opts.category}  onChange={v => setFilters({...filters, category: v})}/>
      <RepChip value={filters.salesperson} onChange={v => setFilters({...filters, salesperson: v})}/>
      {dirty && <button className="reset" onClick={reset}>Reset</button>}
      <div style={{flex: 1}}/>
      <span style={{fontSize: 11, color: 'var(--ink-4)'}}>vs. previous period</span>
    </div>
  );
};

// ----- KPI Card --------------------------------------------------------------
const KpiCard = ({ data, idx }) => {
  const positive = data.invertDelta ? data.delta < 0 : data.delta >= 0;
  return (
    <div className={`kpi-card rise rise-${(idx % 6) + 1}`}>
      <div className="kpi-head">
        <span className="kpi-label">{data.label}</span>
        <div className={`kpi-badge ${idx === 0 ? 'accent' : ''}`}>
          <Icon name={data.icon} size={12} strokeWidth={1.8}/>
        </div>
      </div>
      <div className="kpi-value">{fmtKpi(data.value, data.fmt)}</div>
      <div className="kpi-row">
        <span className={`kpi-delta ${positive ? 'pos' : 'neg'}`}>
          <Icon name={data.delta >= 0 ? 'arrow-up' : 'arrow-down'} size={9} strokeWidth={2.6}/>
          {Math.abs(data.delta).toFixed(1)}%
        </span>
        <span className="kpi-vs">vs. last period</span>
      </div>
      <div className="kpi-spark">
        <Sparkline data={data.spark} gradId={`spark-${data.id}`} stroke="var(--accent)" height={32}/>
      </div>
    </div>
  );
};

const KpiGrid = () => (
  <div className="kpi-grid">
    {KPIS.map((k, i) => <KpiCard key={k.id} data={k} idx={i}/>)}
  </div>
);

Object.assign(window, { Sidebar, TopBar, FilterRow, KpiCard, KpiGrid, PAGE_META });
