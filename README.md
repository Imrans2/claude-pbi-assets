# Claude PBI Assets

Companion repository to the [analytics dashboard](https://github.com/Imrans2/awdesign-dash) — the Power BI report file and all custom visuals it embeds.

## Power BI report

- **`claude-design.pbix`** — open in Power BI Desktop, then publish to a workspace your dashboard's service principal can access.

The dashboard's `/api/embed-token` endpoint generates an embed token for this report at runtime, scoped to the workspace + report IDs in the dashboard's environment variables.

## Custom visuals

Six [pbiviz](https://learn.microsoft.com/power-bi/developer/visuals/) projects, each self-contained:

| Folder | What it is |
|---|---|
| `claude-trendlines` | Multi-category smoothed-line trend chart with hover guideline + tooltip |
| `claude-profitability` | Region × category profitability matrix with margin heat cells |
| `claude-leaderboard` | Top-N salesperson / product leaderboard with rank, target progress, trend arrow |
| `claude-design-table` | Modern data table with conditional formatting and inline bars |
| `claude-design-card` | KPI card (label, value, delta badge, sparkline) |
| `claude-categorybars` | Category bar chart with margin chip and Sales / Profit / Units toggle |

### Build a visual

```bash
cd <visual-folder>
npm install
npm run package        # outputs <name>.pbiviz under dist/
```

### Import into Power BI Desktop

1. Open `claude-design.pbix`
2. **Visualizations pane → ⋯ → Import a visual from a file**
3. Pick the generated `.pbiviz` from `dist/`
4. The visual appears in the Visualizations gallery for any new tile

### Live-debug a visual

```bash
cd <visual-folder>
npm install
npm start              # serves the visual on https://localhost:8080
```

Then in Power BI Desktop, enable **Developer mode** under File → Options → Preview features, and the served visual will appear under the **Visualizations → Developer Visual** slot.

## Tooling

- Node 18+
- [`powerbi-visuals-tools`](https://www.npmjs.com/package/powerbi-visuals-tools) (auto-installed via each visual's `package.json`)
- A code-signing certificate isn't required for personal use; it is for AppSource publishing

## Repo layout

```
claude-pbi-assets/
├── README.md
├── .gitignore
├── claude-design.pbix
├── claude-trendlines/
├── claude-profitability/
├── claude-leaderboard/
├── claude-design-table/
├── claude-design-card/
└── claude-categorybars/
```

`node_modules/`, `dist/`, `.tmp/`, and `*.pbiviz` are git-ignored — clone, then `npm install` per visual to rebuild.
