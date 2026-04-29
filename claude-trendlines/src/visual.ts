"use strict";

import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import "./../style/visual.less";

import { VisualFormattingSettingsModel } from "./settings";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import DataView = powerbi.DataView;
import DataViewMatrix = powerbi.DataViewMatrix;
import DataViewMatrixNode = powerbi.DataViewMatrixNode;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import ISelectionId = powerbi.visuals.ISelectionId;

const SVG_NS = "http://www.w3.org/2000/svg";
const PALETTE = ["#6366F1", "#14B8A6", "#F59E0B", "#EC4899"];

type Mode = "units" | "sales" | "profit";
const MODE_ORDER: Mode[] = ["units", "sales", "profit"];

interface RowLeaf {
    node: DataViewMatrixNode;
    label: string;        // leaf label (e.g. "Jan")
    ancestors: string[];  // ancestor labels root→leaf (e.g. ["2024"])
    fullPath: string;     // ancestor + leaf for tooltip (e.g. "Jan 2024")
}

interface ColLeaf {
    node: DataViewMatrixNode;
    name: string;
    leafIndex: number;
}

interface ChartData {
    rowLeaves: RowLeaf[];
    cols: ColLeaf[];
    // values[rowIdx][colIdx][mode] -> number | null
    values: Array<Array<Partial<Record<Mode, number | null>>>>;
}

let GRAD_COUNTER = 0;

export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost;
    private target: HTMLElement;
    private formattingSettingsService: FormattingSettingsService;
    private settings: VisualFormattingSettingsModel;
    private selectionManager: ISelectionManager;

    private currentMode: Mode | null = null;
    private hidden: Set<string> = new Set();
    private cached: {
        chart: ChartData;
        modes: Mode[];
        valueFormats: Partial<Record<Mode, string | undefined>>;
        rowSelIds: ISelectionId[];
        viewport: powerbi.IViewport;
    } | null = null;

    private tooltipEl: HTMLElement | null = null;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.target = options.element;
        this.target.classList.add("trend-host");
        this.formattingSettingsService = new FormattingSettingsService();
        this.selectionManager = this.host.createSelectionManager();

        this.target.addEventListener("click", (e) => {
            if (e.target === this.target) {
                this.selectionManager.clear().then(() => this.applyDim());
            }
        });
    }

    public update(options: VisualUpdateOptions): void {
        try {
            const dv = options.dataViews?.[0];
            this.settings = this.formattingSettingsService.populateFormattingSettingsModel(
                VisualFormattingSettingsModel,
                dv,
            );

            while (this.target.firstChild) this.target.removeChild(this.target.firstChild);
            this.tooltipEl = null;

            if (!dv || !dv.matrix || !dv.matrix.valueSources?.length) {
                this.renderEmpty("Bind an Axis, Series, and at least one measure (Units / Sales / Profit) to begin.");
                return;
            }

            const matrix = dv.matrix;
            const cols = this.collectColLeaves(matrix);
            const rowLeaves = this.collectRowLeaves(matrix);

            if (cols.length === 0 || rowLeaves.length === 0) {
                this.renderEmpty("Bind an Axis, Series, and at least one measure (Units / Sales / Profit) to begin.");
                return;
            }

            const valueFormats: Partial<Record<Mode, string | undefined>> = {};
            const valueSourceMode: Array<Mode | null> = matrix.valueSources.map(vs => {
                const r = vs.roles || {};
                if (r["units"])  return "units";
                if (r["sales"])  return "sales";
                if (r["profit"]) return "profit";
                return null;
            });
            for (let i = 0; i < matrix.valueSources.length; i++) {
                const m = valueSourceMode[i];
                if (m) valueFormats[m] = matrix.valueSources[i].format;
            }
            const modes: Mode[] = MODE_ORDER.filter(m => valueSourceMode.includes(m));
            if (modes.length === 0) {
                this.renderEmpty("Bind at least one measure (Units / Sales / Profit) to begin.");
                return;
            }

            // Pin / fall back the active mode against what's bound.
            if (!this.currentMode || !modes.includes(this.currentMode)) {
                this.currentMode = modes[0];
            }

            const chart = this.buildGrid(rowLeaves, cols, valueSourceMode, matrix.valueSources.length);
            const rowLevels = matrix.rows?.levels || [];

            const rowSelIds = chart.rowLeaves.map(rl =>
                this.host.createSelectionIdBuilder()
                    .withMatrixNode(rl.node, rowLevels)
                    .createSelectionId()
            );

            this.cached = { chart, modes, valueFormats, rowSelIds, viewport: options.viewport };
            this.renderAll();
        } catch (e) {
            this.renderEmpty("Error: " + String(e));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.settings);
    }

    // -------------------------------------------------------- matrix walking

    private collectColLeaves(matrix: DataViewMatrix): ColLeaf[] {
        // Series is the top-level binding on the columns axis, so its values
        // are exactly matrix.columns.root.children — regardless of whether a
        // synthetic Values level hangs below (which it does whenever multiple
        // measures are bound).
        const out: ColLeaf[] = [];
        const children = matrix.columns?.root?.children || [];
        for (let i = 0; i < children.length; i++) {
            out.push({
                node: children[i],
                name: this.nodeName(children[i]),
                leafIndex: i,
            });
        }
        return out;
    }

    private collectRowLeaves(matrix: DataViewMatrix): RowLeaf[] {
        const out: RowLeaf[] = [];
        const walk = (n: DataViewMatrixNode, ancestors: string[]) => {
            const c = n.children;
            const myName = this.nodeName(n);
            if (!c || c.length === 0) {
                const path = ancestors.concat([myName]).filter(Boolean);
                out.push({
                    node: n,
                    label: myName || "—",
                    ancestors: ancestors.slice(),
                    fullPath: path.join(" "),
                });
                return;
            }
            const nextAncestors = myName ? ancestors.concat([myName]) : ancestors;
            for (const child of c) walk(child, nextAncestors);
        };
        if (matrix.rows?.root?.children) {
            for (const child of matrix.rows.root.children) walk(child, []);
        }
        return out;
    }

    private xLabelFor(rl: RowLeaf): string {
        // Append the topmost ancestor (year, in a Year > Month hierarchy) for
        // context. "Jan" alone is ambiguous when the data spans years.
        if (rl.ancestors.length > 0) {
            return `${rl.label} ${rl.ancestors[0]}`;
        }
        return rl.label;
    }

    private nodeName(n: DataViewMatrixNode): string {
        return n.value == null ? "" : String(n.value);
    }

    private buildGrid(
        rowLeaves: RowLeaf[],
        cols: ColLeaf[],
        valueSourceMode: Array<Mode | null>,
        valueSourceCount: number,
    ): ChartData {
        const values: Array<Array<Partial<Record<Mode, number | null>>>> = [];
        for (const rl of rowLeaves) {
            const rowVals: Array<Partial<Record<Mode, number | null>>> = [];
            const cellMap = rl.node.values as { [k: number]: { value: powerbi.PrimitiveValue } } | undefined;
            for (const col of cols) {
                const cell: Partial<Record<Mode, number | null>> = {};
                for (let vIdx = 0; vIdx < valueSourceCount; vIdx++) {
                    const mode = valueSourceMode[vIdx];
                    if (!mode) continue;
                    const idx = col.leafIndex * valueSourceCount + vIdx;
                    const raw = cellMap?.[idx]?.value;
                    if (raw == null) {
                        cell[mode] = null;
                    } else {
                        const n = Number(raw);
                        cell[mode] = Number.isFinite(n) ? n : null;
                    }
                }
                rowVals.push(cell);
            }
            values.push(rowVals);
        }
        return { rowLeaves, cols, values };
    }

    // ---------------------------------------------------------------- format

    private formatValue(value: number | null, format?: string): string {
        if (value == null) return "—";
        const f = format || "";
        const isPct = f.indexOf("%") >= 0;
        const isCurrency = /[$€£¥]|USD|EUR|GBP/.test(f);
        if (isPct) return (value * 100).toFixed(1) + "%";
        if (isCurrency) return this.fmtCompactCurrency(value);
        const abs = Math.abs(value);
        if (abs >= 1e6) return this.fmtCompactNumber(value);
        if (Number.isInteger(value)) return value.toLocaleString("en-US");
        return value.toLocaleString("en-US", { maximumFractionDigits: 1 });
    }

    private fmtCompactCurrency(n: number): string {
        const abs = Math.abs(n);
        const s = n < 0 ? "-" : "";
        if (abs >= 1e9) return s + "$" + (abs / 1e9).toFixed(2) + "B";
        if (abs >= 1e6) return s + "$" + (abs / 1e6).toFixed(2) + "M";
        if (abs >= 1e3) return s + "$" + (abs / 1e3).toFixed(1) + "K";
        return s + "$" + abs.toLocaleString("en-US");
    }

    private fmtCompactNumber(n: number): string {
        const abs = Math.abs(n);
        const s = n < 0 ? "-" : "";
        if (abs >= 1e9) return s + (abs / 1e9).toFixed(2) + "B";
        if (abs >= 1e6) return s + "$" + (abs / 1e6).toFixed(2) + "M";
        if (abs >= 1e3) return s + (abs / 1e3).toFixed(1) + "K";
        return s + abs.toLocaleString("en-US");
    }

    private modeLabel(m: Mode): string {
        return m === "units" ? "Units" : m === "sales" ? "Sales" : "Profit";
    }

    private seriesColour(idx: number): string {
        return PALETTE[((idx % PALETTE.length) + PALETTE.length) % PALETTE.length];
    }

    // ---------------------------------------------------------------- render

    private renderEmpty(msg: string): void {
        const el = document.createElement("div");
        el.className = "trend-empty";
        el.textContent = msg;
        this.target.appendChild(el);
    }

    private renderAll(): void {
        if (!this.cached) return;
        while (this.target.firstChild) this.target.removeChild(this.target.firstChild);
        const card = this.buildCard();
        this.target.appendChild(card);
        this.applyDim();
    }

    private buildCard(): HTMLElement {
        const c = this.settings.cardSettings;
        const { chart, modes } = this.cached!;

        const card = document.createElement("div");
        card.className = "trend-card";

        // -- Head --
        const head = document.createElement("div");
        head.className = "trend-head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "trend-titlewrap";

        const title = document.createElement("h3");
        title.className = "trend-title";
        title.textContent = (c.title.value || "Sales Trend by Category").trim() || "Sales Trend by Category";
        titleWrap.appendChild(title);

        if (c.showSubtitle.value) {
            const sub = document.createElement("p");
            sub.className = "trend-sub";
            sub.textContent = (c.subtitle.value || "").trim();
            titleWrap.appendChild(sub);
        }
        head.appendChild(titleWrap);

        const toggle = document.createElement("div");
        toggle.className = "seg-toggle";
        for (const m of modes) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.textContent = this.modeLabel(m);
            if (m === this.currentMode) btn.classList.add("active");
            btn.addEventListener("click", (ev) => {
                ev.stopPropagation();
                if (this.currentMode === m) return;
                this.currentMode = m;
                this.renderAll();
            });
            toggle.appendChild(btn);
        }
        head.appendChild(toggle);
        card.appendChild(head);

        // -- Body: legend + chart --
        const body = document.createElement("div");
        body.className = "trend-body";

        // Legend (clickable to toggle visibility)
        const legend = document.createElement("div");
        legend.className = "trend-legend";
        for (let cIdx = 0; cIdx < chart.cols.length; cIdx++) {
            const col = chart.cols[cIdx];
            const item = document.createElement("span");
            item.className = "trend-legend-item";
            const isHidden = this.hidden.has(col.name);
            if (isHidden) item.classList.add("muted");
            const dot = document.createElement("span");
            dot.className = "trend-legend-dot";
            dot.style.background = this.seriesColour(cIdx);
            item.appendChild(dot);
            item.appendChild(document.createTextNode(col.name || "—"));
            item.addEventListener("click", (ev) => {
                ev.stopPropagation();
                if (this.hidden.has(col.name)) this.hidden.delete(col.name);
                else this.hidden.add(col.name);
                this.renderAll();
            });
            legend.appendChild(item);
        }
        body.appendChild(legend);

        // Chart
        body.appendChild(this.renderChart());
        card.appendChild(body);

        // Tooltip
        const tt = document.createElement("div");
        tt.className = "trend-tooltip";
        tt.style.display = "none";
        card.appendChild(tt);
        this.tooltipEl = tt;

        return card;
    }

    private renderChart(): HTMLElement {
        const wrap = document.createElement("div");
        wrap.className = "trend-chart-wrap";

        const { chart, valueFormats, viewport } = this.cached!;
        const mode = this.currentMode!;
        const fmt = valueFormats[mode];

        const w = Math.max(120, viewport.width - 16);
        const h = Math.max(180, viewport.height - 110);

        const pad = { l: 50, r: 14, t: 10, b: 26 };
        const innerW = Math.max(0, w - pad.l - pad.r);
        const innerH = Math.max(0, h - pad.t - pad.b);

        const visibleCols = chart.cols.filter(c => !this.hidden.has(c.name));
        const allValues: number[] = [];
        for (let r = 0; r < chart.rowLeaves.length; r++) {
            for (const col of visibleCols) {
                const v = chart.values[r][col.leafIndex]?.[mode];
                if (v != null && Number.isFinite(v)) allValues.push(v);
            }
        }
        const rawMax = allValues.length > 0 ? Math.max(...allValues) : 1;
        const max = rawMax * 1.1 || 1;

        const xFor = (i: number) =>
            pad.l + (i / Math.max(chart.rowLeaves.length - 1, 1)) * innerW;
        const yFor = (v: number) =>
            pad.t + (1 - v / max) * innerH;

        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "trend-svg");
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.setAttribute("preserveAspectRatio", "none");

        // Gridlines + Y ticks
        for (let i = 0; i <= 4; i++) {
            const v = max * (i / 4);
            const y = yFor(v);
            const line = document.createElementNS(SVG_NS, "line");
            line.setAttribute("class", "trend-gridline");
            line.setAttribute("x1", String(pad.l));
            line.setAttribute("x2", String(w - pad.r));
            line.setAttribute("y1", String(y));
            line.setAttribute("y2", String(y));
            line.setAttribute("stroke-dasharray", "2 4");
            svg.appendChild(line);

            const text = document.createElementNS(SVG_NS, "text");
            text.setAttribute("class", "trend-axis-tick");
            text.setAttribute("x", String(pad.l - 8));
            text.setAttribute("y", String(y));
            text.setAttribute("text-anchor", "end");
            text.setAttribute("dominant-baseline", "middle");
            text.textContent = this.formatValue(v, fmt);
            svg.appendChild(text);
        }

        // Lines
        const smoothPath = (pts: Array<[number, number]>): string => {
            if (pts.length < 2) return "";
            let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
            for (let i = 1; i < pts.length; i++) {
                const [x1, y1] = pts[i - 1];
                const [x2, y2] = pts[i];
                const cx = (x1 + x2) / 2;
                d += ` C${cx.toFixed(1)} ${y1.toFixed(1)}, ${cx.toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`;
            }
            return d;
        };

        for (const col of visibleCols) {
            const pts: Array<[number, number]> = [];
            for (let i = 0; i < chart.rowLeaves.length; i++) {
                const v = chart.values[i][col.leafIndex]?.[mode];
                if (v == null || !Number.isFinite(v)) continue;
                pts.push([xFor(i), yFor(v as number)]);
            }
            if (pts.length < 1) continue;
            const path = document.createElementNS(SVG_NS, "path");
            path.setAttribute("d", pts.length === 1 ? `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}` : smoothPath(pts));
            path.setAttribute("fill", "none");
            path.setAttribute("stroke", this.seriesColour(col.leafIndex));
            path.setAttribute("stroke-width", "2");
            path.setAttribute("stroke-linecap", "round");
            path.setAttribute("stroke-linejoin", "round");
            svg.appendChild(path);
        }

        // X-axis labels (clickable for cross-filter). Aim for ~6 visible
        // anchors so labels like "Jul 2017" don't crowd each other.
        const xLabels: SVGTextElement[] = [];
        const targetXLabels = 6;
        const stride = Math.max(1, Math.ceil(chart.rowLeaves.length / targetXLabels));
        for (let i = 0; i < chart.rowLeaves.length; i++) {
            const isFirst = i === 0;
            const isLast = i === chart.rowLeaves.length - 1;
            if (i % stride !== 0 && !isLast && !isFirst) continue;
            const text = document.createElementNS(SVG_NS, "text");
            text.setAttribute("class", "trend-axis-tick trend-x-label");
            text.setAttribute("x", xFor(i).toFixed(1));
            text.setAttribute("y", String(h - 6));
            text.setAttribute("text-anchor", "middle");
            text.textContent = this.xLabelFor(chart.rowLeaves[i]);
            text.style.cursor = "pointer";
            text.addEventListener("click", (ev) => {
                ev.stopPropagation();
                const multi = (ev as MouseEvent).ctrlKey || (ev as MouseEvent).metaKey;
                const selId = this.cached!.rowSelIds[i];
                if (selId) this.selectionManager.select(selId, multi).then(() => this.applyDim());
            });
            xLabels.push(text as unknown as SVGTextElement);
            svg.appendChild(text);
        }

        // Hover layer (full chart area) for crosshair + tooltip
        const hover = document.createElementNS(SVG_NS, "rect");
        hover.setAttribute("x", String(pad.l));
        hover.setAttribute("y", String(pad.t));
        hover.setAttribute("width", String(innerW));
        hover.setAttribute("height", String(innerH));
        hover.setAttribute("fill", "transparent");
        svg.appendChild(hover);

        const crosshair = document.createElementNS(SVG_NS, "g");
        crosshair.style.display = "none";
        svg.appendChild(crosshair);

        const positionCrosshair = (idx: number) => {
            while (crosshair.firstChild) crosshair.removeChild(crosshair.firstChild);
            const cx = xFor(idx);
            const line = document.createElementNS(SVG_NS, "line");
            line.setAttribute("x1", cx.toFixed(1));
            line.setAttribute("x2", cx.toFixed(1));
            line.setAttribute("y1", String(pad.t));
            line.setAttribute("y2", String(pad.t + innerH));
            line.setAttribute("stroke", "rgba(15,23,42,0.16)");
            line.setAttribute("stroke-dasharray", "2 3");
            crosshair.appendChild(line);
            for (const col of visibleCols) {
                const v = chart.values[idx][col.leafIndex]?.[mode];
                if (v == null) continue;
                const dot = document.createElementNS(SVG_NS, "circle");
                dot.setAttribute("cx", cx.toFixed(1));
                dot.setAttribute("cy", yFor(v as number).toFixed(1));
                dot.setAttribute("r", "3.5");
                dot.setAttribute("fill", "white");
                dot.setAttribute("stroke", this.seriesColour(col.leafIndex));
                dot.setAttribute("stroke-width", "1.8");
                crosshair.appendChild(dot);
            }
            crosshair.style.display = "";
        };

        const handleMove = (ev: MouseEvent) => {
            const rect = (svg as unknown as SVGElement).getBoundingClientRect();
            const xRel = ev.clientX - rect.left;
            const ratio = (xRel * (w / rect.width) - pad.l) / innerW;
            const idx = Math.max(0, Math.min(chart.rowLeaves.length - 1, Math.round(ratio * (chart.rowLeaves.length - 1))));
            positionCrosshair(idx);
            this.showTooltip(idx);
            this.positionTooltip(ev);
        };
        const handleLeave = () => {
            crosshair.style.display = "none";
            this.hideTooltip();
        };
        hover.addEventListener("mousemove", handleMove as EventListener);
        hover.addEventListener("mouseleave", handleLeave);

        // Click on hover layer also cross-filters at the snapped index
        hover.addEventListener("click", (ev) => {
            const e = ev as MouseEvent;
            e.stopPropagation();
            const rect = (svg as unknown as SVGElement).getBoundingClientRect();
            const xRel = e.clientX - rect.left;
            const ratio = (xRel * (w / rect.width) - pad.l) / innerW;
            const idx = Math.max(0, Math.min(chart.rowLeaves.length - 1, Math.round(ratio * (chart.rowLeaves.length - 1))));
            const multi = e.ctrlKey || e.metaKey;
            const selId = this.cached!.rowSelIds[idx];
            if (selId) this.selectionManager.select(selId, multi).then(() => this.applyDim());
        });

        wrap.appendChild(svg);
        return wrap;
    }

    private showTooltip(idx: number): void {
        if (!this.tooltipEl || !this.cached) return;
        const { chart, valueFormats } = this.cached;
        const rl = chart.rowLeaves[idx];
        const tt = this.tooltipEl;
        while (tt.firstChild) tt.removeChild(tt.firstChild);

        const head = document.createElement("h6");
        head.textContent = rl.fullPath || rl.label;
        tt.appendChild(head);

        const mode = this.currentMode!;
        const visibleCols = chart.cols.filter(c => !this.hidden.has(c.name));
        for (const col of visibleCols) {
            const v = chart.values[idx][col.leafIndex]?.[mode];
            if (v == null) continue;
            const row = document.createElement("div");
            row.className = "tt-row";
            const lbl = document.createElement("span");
            lbl.className = "tt-lbl";
            const swatch = document.createElement("span");
            swatch.className = "tt-swatch";
            swatch.style.background = this.seriesColour(col.leafIndex);
            lbl.appendChild(swatch);
            lbl.appendChild(document.createTextNode(col.name || "—"));
            row.appendChild(lbl);
            const val = document.createElement("span");
            val.className = "tt-val";
            val.textContent = this.formatValue(v as number, valueFormats[mode]);
            row.appendChild(val);
            tt.appendChild(row);
        }

        tt.style.display = "";
    }

    private positionTooltip(ev: MouseEvent): void {
        if (!this.tooltipEl) return;
        const card = this.tooltipEl.parentElement;
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const x = ev.clientX - rect.left + 14;
        const y = ev.clientY - rect.top - 12;

        const ttW = this.tooltipEl.offsetWidth || 180;
        const ttH = this.tooltipEl.offsetHeight || 90;
        const maxX = rect.width - ttW - 6;
        const maxY = rect.height - ttH - 6;

        this.tooltipEl.style.left = Math.max(6, Math.min(maxX, x)).toFixed(0) + "px";
        this.tooltipEl.style.top  = Math.max(6, Math.min(maxY, y)).toFixed(0) + "px";
    }

    private hideTooltip(): void {
        if (this.tooltipEl) this.tooltipEl.style.display = "none";
    }

    private applyDim(): void {
        // Lines themselves don't dim per axis selection — PBI's filter takes
        // care of subsetting the data, and re-render reflects it. This stays a
        // hook for parity with the other visuals.
        const _ = this.selectionManager.getSelectionIds();
        void _;
    }
}
