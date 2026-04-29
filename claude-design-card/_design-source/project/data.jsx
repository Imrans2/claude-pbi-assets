// AdventureWorks-style mock data ----------------------------------------------

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

// Sales / Cost / Profit by month — synthesized to look like a real seasonal curve.
const TREND = (() => {
  const base = [
    1.82, 1.95, 2.21, 2.18, 2.44, 2.61, 2.84, 2.79, 3.02, 3.18, 3.41, 3.96,
    2.04, 2.18, 2.41, 2.56, 2.78, 2.95, 3.21, 3.18, 3.42, 3.66, 3.94, 4.52,
  ];
  return base.map((sales, i) => {
    const cost = sales * (0.58 + (i % 5) * 0.012);
    const profit = sales - cost;
    const month = MONTHS[i % 12];
    const year = i < 12 ? 2024 : 2025;
    return {
      label: `${month} ${String(year).slice(2)}`,
      month, year,
      sales: Math.round(sales * 1_000_000),
      cost:  Math.round(cost  * 1_000_000),
      profit: Math.round(profit * 1_000_000),
    };
  });
})();

const KPIS = [
  { id: 'sales',   label: 'Total Sales',        value: 38_420_000, delta:  12.4, fmt: 'usd', spark: [22,28,26,33,31,38,42,40,47,52,58,64], grad: 'primary',   icon: 'trending' },
  { id: 'cost',    label: 'Total Cost',         value: 23_180_000, delta:   8.1, fmt: 'usd', spark: [18,20,22,24,23,28,30,32,34,36,40,44], grad: 'amber',     icon: 'layers',  invertDelta: true },
  { id: 'profit',  label: 'Gross Profit',       value: 15_240_000, delta:  18.7, fmt: 'usd', spark: [10,12,11,14,16,18,20,19,22,25,28,32], grad: 'emerald',   icon: 'sparkle' },
  { id: 'margin',  label: 'Gross Margin',       value: 39.7,       delta:   2.1, fmt: 'pct', spark: [36,37,37,38,38,39,39,40,40,40,39,40], grad: 'secondary', icon: 'gauge' },
  { id: 'orders',  label: 'Orders',             value: 84_217,     delta:   6.8, fmt: 'num', spark: [60,62,65,68,70,72,76,78,80,82,84,84], grad: 'violet',    icon: 'cart' },
  { id: 'aov',     label: 'Avg. Order Value',   value: 456,        delta:   4.2, fmt: 'usd', spark: [380,390,395,402,410,418,425,430,438,445,450,456], grad: 'rose', icon: 'receipt' },
];

const REGIONS = [
  { name: 'United States',   territory: 'Northwest', sales: 14_820_000, profit: 6_120_000, margin: 41.3, yoy:  11.2 },
  { name: 'United States',   territory: 'Southwest', sales:  9_640_000, profit: 3_710_000, margin: 38.5, yoy:   8.6 },
  { name: 'Canada',          territory: 'Central',   sales:  4_280_000, profit: 1_640_000, margin: 38.3, yoy:  14.1 },
  { name: 'United Kingdom',  territory: 'Europe',    sales:  3_910_000, profit: 1_580_000, margin: 40.4, yoy:  18.9 },
  { name: 'Germany',         territory: 'Europe',    sales:  2_840_000, profit: 1_120_000, margin: 39.4, yoy:  22.4 },
  { name: 'France',          territory: 'Europe',    sales:  2_180_000, profit:   820_000, margin: 37.6, yoy:  -2.1 },
  { name: 'Australia',       territory: 'Pacific',   sales:    750_000, profit:   250_000, margin: 33.3, yoy:  -5.4 },
];

const CATEGORIES = [
  { name: 'Bikes',       sales: 24_640_000, profit:  9_120_000, margin: 37.0, units: 28_410, sub: ['Mountain','Road','Touring'] },
  { name: 'Components',  sales:  6_410_000, profit:  2_310_000, margin: 36.0, units: 41_220, sub: ['Brakes','Cranksets','Wheels'] },
  { name: 'Clothing',    sales:  4_220_000, profit:  1_980_000, margin: 46.9, units: 52_140, sub: ['Jerseys','Shorts','Gloves'] },
  { name: 'Accessories', sales:  3_150_000, profit:  1_830_000, margin: 58.1, units: 78_340, sub: ['Helmets','Bottles','Pumps'] },
];

const SALESPEOPLE = [
  { name: 'Jillian Carson',     territory: 'Northwest', sales: 3_840_000, profit: 1_590_000, margin: 41.4, target:  98, trend:  12.1 },
  { name: 'Linda Mitchell',     territory: 'Southwest', sales: 3_410_000, profit: 1_320_000, margin: 38.7, target:  92, trend:   8.4 },
  { name: 'Michael Blythe',     territory: 'Northeast', sales: 3_180_000, profit: 1_280_000, margin: 40.3, target: 104, trend:  14.7 },
  { name: 'Tsvi Reiter',        territory: 'Southeast', sales: 2_910_000, profit: 1_120_000, margin: 38.5, target:  87, trend:   3.2 },
  { name: 'Jae Pak',            territory: 'Canada',    sales: 2_640_000, profit: 1_010_000, margin: 38.3, target:  95, trend:  11.6 },
  { name: 'Shu Ito',            territory: 'Pacific',   sales: 2_180_000, profit:   790_000, margin: 36.2, target:  78, trend:  -1.8 },
  { name: 'Rachel Valdez',      territory: 'Europe',    sales: 1_950_000, profit:   780_000, margin: 40.0, target:  88, trend:  19.4 },
  { name: 'José Saraiva',       territory: 'Europe',    sales: 1_640_000, profit:   620_000, margin: 37.8, target:  82, trend:   6.0 },
  { name: 'Pamela Ansman-Wolfe', territory: 'Central',  sales: 1_420_000, profit:   540_000, margin: 38.0, target:  74, trend:  -3.4 },
  { name: 'Garrett Vargas',     territory: 'Canada',    sales: 1_210_000, profit:   460_000, margin: 38.0, target:  68, trend:   2.4 },
];

// Region × Category profit matrix (margin %)
const MATRIX = [
  { region: 'Northwest US', Bikes: 38.2, Components: 35.1, Clothing: 47.1, Accessories: 58.4 },
  { region: 'Southwest US', Bikes: 36.4, Components: 34.0, Clothing: 45.8, Accessories: 56.9 },
  { region: 'Canada',       Bikes: 35.1, Components: 33.8, Clothing: 46.2, Accessories: 57.3 },
  { region: 'UK & Ireland', Bikes: 39.6, Components: 36.4, Clothing: 48.0, Accessories: 59.1 },
  { region: 'Germany',      Bikes: 38.8, Components: 35.9, Clothing: 47.4, Accessories: 58.6 },
  { region: 'France',       Bikes: 34.2, Components: 33.1, Clothing: 44.6, Accessories: 55.8 },
  { region: 'Pacific',      Bikes: 31.8, Components: 32.2, Clothing: 43.1, Accessories: 54.4 },
];

const CUSTOMER_SEGMENTS = [
  { name: 'Specialty Bike Shop', share: 42, sales: 16_140_000, color: 'var(--grad-primary-a)' },
  { name: 'Value Added Reseller', share: 28, sales: 10_760_000, color: 'var(--grad-secondary-a)' },
  { name: 'Warehouse',            share: 18, sales:  6_920_000, color: 'var(--grad-violet-a)' },
  { name: 'Direct Consumer',      share: 12, sales:  4_600_000, color: 'var(--grad-emerald-a)' },
];

const TOP_CUSTOMERS = [
  { name: 'Progressive Sports',     orders: 218, sales: 1_240_000 },
  { name: 'Eastside Department',    orders: 196, sales: 1_080_000 },
  { name: 'Westside Plaza',         orders: 184, sales:   980_000 },
  { name: 'Riders Company',         orders: 161, sales:   870_000 },
  { name: 'Metropolitan Sports',    orders: 142, sales:   790_000 },
];

const INSIGHTS = [
  { kind: 'positive', title: 'Bikes still lead revenue',
    body: 'Bikes contribute 64% of total sales, but margin in Western territories slipped 1.8 pts QoQ — watch promotional discounting in Pacific.' },
  { kind: 'positive', title: 'Top 10 reps drive 58% of revenue',
    body: 'Concentration risk is creeping up. Three reps (Carson, Blythe, Valdez) added $4.1M combined this quarter.' },
  { kind: 'neutral',  title: 'Accessories punch above their weight',
    body: 'Only 8% of sales but 12% of gross profit at a 58.1% margin — strong candidate for cross-sell on the bike checkout flow.' },
  { kind: 'warning',  title: 'France & Pacific softening',
    body: 'France −2.1% YoY, Pacific −5.4%. Both regions show falling order counts despite stable AOV. Likely demand-side, not pricing.' },
  { kind: 'positive', title: 'Europe momentum compounding',
    body: 'Germany +22.4% and UK +18.9% YoY. Forecast model puts Europe at 28% of group sales by Q4 if current trajectory holds.' },
];

// Formatters --------------------------------------------------------------------
const fmtUsd = (n, compact = true) => {
  if (compact) {
    if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (n >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  }
  return '$' + n.toLocaleString('en-US');
};
const fmtNum = (n) => {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return n.toLocaleString('en-US');
};
const fmtPct = (n, digits = 1) => `${n.toFixed(digits)}%`;
const fmtDelta = (n) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

const fmtKpi = (v, kind) => {
  if (kind === 'usd') return fmtUsd(v);
  if (kind === 'pct') return fmtPct(v);
  return fmtNum(v);
};

Object.assign(window, {
  TREND, KPIS, REGIONS, CATEGORIES, SALESPEOPLE, MATRIX,
  CUSTOMER_SEGMENTS, TOP_CUSTOMERS, INSIGHTS, MONTHS,
  fmtUsd, fmtNum, fmtPct, fmtDelta, fmtKpi,
});
