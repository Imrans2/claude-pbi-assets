// Main app entry point ---------------------------------------------------------

const { useState: useAppState } = React;

const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accent": "indigo",
  "showInsightStrip": true,
  "compactKpis": false
}/*EDITMODE-END*/;

const ACCENTS = {
  indigo:  { a: '#6366F1', b: '#8B5CF6', soft: '#EEF0FE' },
  teal:    { a: '#0F9F8F', b: '#14B8A6', soft: '#E6F7F4' },
  slate:   { a: '#334155', b: '#475569', soft: '#F1F5F9' },
  rose:    { a: '#E11D48', b: '#F43F5E', soft: '#FCE9EC' },
};

const OverviewPage = () => (
  <>
    <KpiGrid/>
    <div className="dash-grid">
      <SalesProfitTrend/>
      <CustomerInsightsCompact/>
      <RegionalPanel span="col-5"/>
      <SalespersonLeaderboard span="col-7" limit={6}/>
      <ProductCategoryPanel span="col-7"/>
      <ProfitabilityMatrix span="col-5"/>
    </div>
  </>
);

const App = () => {
  const [tweaks, setTweak] = useTweaks(TWEAK_DEFAULTS);
  const [active, setActive] = useAppState('overview');
  const [filters, setFilters] = useAppState({
    date: { year: null, quarter: null, month: null },
    region: 'All regions', territory: 'All territories',
    category: 'All categories', salesperson: 'All reps',
  });

  React.useEffect(() => {
    const a = ACCENTS[tweaks.accent] || ACCENTS.indigo;
    const root = document.documentElement;
    root.style.setProperty('--accent', a.a);
    root.style.setProperty('--accent-2', a.b);
    root.style.setProperty('--accent-soft', a.soft);
    root.style.setProperty('--accent-grad', `linear-gradient(135deg, ${a.a} 0%, ${a.b} 100%)`);
  }, [tweaks.accent]);

  const renderPage = () => {
    switch (active) {
      case 'regional':    return <RegionalPage/>;
      case 'product':     return <ProductPage/>;
      case 'salesperson': return <SalespersonPage/>;
      case 'segments':    return <SegmentsPage/>;
      case 'profit':      return <ProfitabilityPage/>;
      case 'forecast':    return <ForecastPage/>;
      default:            return <OverviewPage/>;
    }
  };

  return (
    <>
      <div className="app" data-screen-label="Executive Dashboard">
        <Sidebar active={active} onNav={setActive}/>
        <main className="main">
          <TopBar active={active}/>
          <FilterRow filters={filters} setFilters={setFilters}/>
          {renderPage()}
          {active === 'overview' && tweaks.showInsightStrip && <ExecutiveInsightStrip/>}
        </main>
      </div>

      <TweaksPanel title="Dashboard Tweaks">
        <TweakSection label="Theme">
          <TweakSelect label="Accent color" value={tweaks.accent}
            options={[
              { value: 'indigo', label: 'Indigo (default)' },
              { value: 'teal',   label: 'Teal' },
              { value: 'slate',  label: 'Slate (monochrome)' },
              { value: 'rose',   label: 'Rose' },
            ]}
            onChange={v => setTweak('accent', v)}/>
        </TweakSection>
        <TweakSection label="Layout">
          <TweakToggle label="Executive Insights strip"
            description="Show AI-generated insight cards on overview."
            value={tweaks.showInsightStrip}
            onChange={v => setTweak('showInsightStrip', v)}/>
        </TweakSection>
      </TweaksPanel>
    </>
  );
};

ReactDOM.createRoot(document.getElementById('root')).render(<App/>);
