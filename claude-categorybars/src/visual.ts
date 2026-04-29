"use strict";

import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import "./../style/visual.less";

import { VisualFormattingSettingsModel } from "./settings";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import DataView = powerbi.DataView;
import DataViewMetadataColumn = powerbi.DataViewMetadataColumn;
import ISelectionManager = powerbi.extensibility.ISelectionManager;
import ISelectionId = powerbi.visuals.ISelectionId;

const SVG_NS = "http://www.w3.org/2000/svg";

type Mode = "sales" | "profit" | "units";

interface RoleSlot {
    column: DataViewMetadataColumn;
    index: number;
}

interface RoleMap {
    category?: RoleSlot;
    sales?: RoleSlot;
    profit?: RoleSlot;
    units?: RoleSlot;
}

interface BarData {
    name: string;
    sales: number | null;
    profit: number | null;
    units: number | null;
    tableRowIndex: number;
}

let GRAD_COUNTER = 0;

export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost;
    private target: HTMLElement;
    private formattingSettingsService: FormattingSettingsService;
    private settings: VisualFormattingSettingsModel;
    private selectionManager: ISelectionManager;

    private currentMode: Mode | null = null;
    private cached: {
        rawRows: BarData[];
        roles: RoleMap;
        modes: Mode[];
        userSorted: boolean;
        viewport: powerbi.IViewport;
    } | null = null;

    private barEls: SVGElement[] = [];
    private barSelIds: ISelectionId[] = [];
    private tooltipEl: HTMLElement | null = null;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.target = options.element;
        this.target.classList.add("bars-host");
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

            if (!dv || !dv.table || !dv.table.columns || !dv.table.rows) {
                this.renderEmpty("Bind a Category and at least one measure (Sales / Profit / Units) to begin.");
                return;
            }

            const roles = this.scanRoles(dv);
            const modes: Mode[] = [];
            if (roles.sales)  modes.push("sales");
            if (roles.profit) modes.push("profit");
            if (roles.units)  modes.push("units");

            if (!roles.category || modes.length === 0) {
                this.renderEmpty("Bind a Category and at least one measure (Sales / Profit / Units) to begin.");
                return;
            }

            // Pin / fall back the current mode against what's actually bound.
            if (!this.currentMode || !modes.includes(this.currentMode)) {
                this.currentMode = modes[0];
            }

            const rawRows = this.parseRows(dv, roles);
            const userSorted = dv.table.columns.some(c => c.sort != null);

            this.cached = {
                rawRows,
                roles,
                modes,
                userSorted,
                viewport: options.viewport,
            };
            this.lastDataView = dv;

            this.renderAll();
        } catch (e) {
            this.renderEmpty("Error: " + String(e));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.settings);
    }

    // -------------------------------------------------------------- parsing

    private scanRoles(dv: DataView): RoleMap {
        const out: RoleMap = {};
        for (let i = 0; i < dv.table.columns.length; i++) {
            const col = dv.table.columns[i];
            const r = col.roles || {};
            if (r["category"] && !out.category) out.category = { column: col, index: i };
            else if (r["sales"]  && !out.sales)  out.sales  = { column: col, index: i };
            else if (r["profit"] && !out.profit) out.profit = { column: col, index: i };
            else if (r["units"]  && !out.units)  out.units  = { column: col, index: i };
        }
        return out;
    }

    private parseRows(dv: DataView, roles: RoleMap): BarData[] {
        const out: BarData[] = [];
        for (let r = 0; r < dv.table.rows.length; r++) {
            const tuple = dv.table.rows[r];
            out.push({
                name:   roles.category ? String(tuple[roles.category.index] ?? "") : "",
                sales:  roles.sales  ? this.toNumber(tuple[roles.sales.index])  : null,
                profit: roles.profit ? this.toNumber(tuple[roles.profit.index]) : null,
                units:  roles.units  ? this.toNumber(tuple[roles.units.index])  : null,
                tableRowIndex: r,
            });
        }
        return out;
    }

    private sortedRows(): BarData[] {
        if (!this.cached) return [];
        const { rawRows, userSorted } = this.cached;
        if (userSorted) return rawRows;
        const mode = this.currentMode!;
        return [...rawRows].sort((a, b) => {
            const av = a[mode] ?? -Infinity;
            const bv = b[mode] ?? -Infinity;
            return bv - av;
        });
    }

    private toNumber(v: powerbi.PrimitiveValue | undefined): number | null {
        if (v == null) return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }

    // ---------------------------------------------------------------- format

    private formatNumber(value: number | null, format?: string): string {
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
        if (abs >= 1e6) return s + (abs / 1e6).toFixed(2) + "M";
        if (abs >= 1e3) return s + (abs / 1e3).toFixed(1) + "K";
        return s + abs.toLocaleString("en-US");
    }

    private modeLabel(m: Mode): string {
        return m === "sales" ? "Sales" : m === "profit" ? "Profit" : "Units";
    }

    // ---------------------------------------------------------------- render

    private renderEmpty(msg: string): void {
        const el = document.createElement("div");
        el.className = "bars-empty";
        el.textContent = msg;
        this.target.appendChild(el);
    }

    private renderAll(): void {
        if (!this.cached) return;
        while (this.target.firstChild) this.target.removeChild(this.target.firstChild);

        const data = this.sortedRows();
        // Match a selectionId to each rendered bar via the original table row
        // index so cross-filter survives the toggle re-sort.
        this.barSelIds = data.map(r => this.makeRowSelectionId(r.tableRowIndex));

        const card = this.buildCard(data);
        this.target.appendChild(card);

        this.applyDim();
    }

    private makeRowSelectionId(rowIdx: number): ISelectionId {
        // Use the host's most recent dataView via formatting service is awkward;
        // instead we rebuild via a stored reference. Constructor stores host and
        // each update() builds new builders from the current dataView; we cache
        // that dataView here implicitly via the index and rely on PBI to keep
        // the table ref alive across the synchronous render pass.
        const dv = this.lastDataView;
        if (!dv || !dv.table) {
            // Fallback: use a builder without a table — selectionId still works
            // for clearing but won't cross-filter. Should not happen in normal flow.
            return this.host.createSelectionIdBuilder().createSelectionId();
        }
        return this.host.createSelectionIdBuilder()
            .withTable(dv.table, rowIdx)
            .createSelectionId();
    }

    private lastDataView: DataView | null = null;

    private buildCard(data: BarData[]): HTMLElement {
        const c = this.settings.cardSettings;
        const { roles, modes, viewport } = this.cached!;

        const card = document.createElement("div");
        card.className = "bars-card";

        // -- Head --
        const head = document.createElement("div");
        head.className = "bars-head";

        const titleWrap = document.createElement("div");
        titleWrap.className = "bars-titlewrap";

        const title = document.createElement("h3");
        title.className = "bars-title";
        title.textContent = (c.title.value || "Product Categories").trim() || "Product Categories";
        titleWrap.appendChild(title);

        if (c.showSubtitle.value) {
            const sub = document.createElement("p");
            sub.className = "bars-sub";
            sub.textContent = (c.subtitle.value || "").trim();
            titleWrap.appendChild(sub);
        }
        head.appendChild(titleWrap);

        // -- Segmented toggle --
        const toggle = document.createElement("div");
        toggle.className = "seg-toggle";
        for (const m of modes) {
            const btn = document.createElement("button");
            btn.textContent = this.modeLabel(m);
            btn.type = "button";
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

        // -- Body / chart --
        const body = document.createElement("div");
        body.className = "bars-body";
        body.appendChild(this.renderChart(data, roles, viewport));
        card.appendChild(body);

        // -- Tooltip --
        const tt = document.createElement("div");
        tt.className = "bars-tooltip";
        tt.style.display = "none";
        card.appendChild(tt);
        this.tooltipEl = tt;

        return card;
    }

    private renderChart(data: BarData[], roles: RoleMap, viewport: powerbi.IViewport): HTMLElement {
        const wrap = document.createElement("div");
        wrap.className = "bars-chart-wrap";

        const mode = this.currentMode!;
        const accessor = (d: BarData) => d[mode];
        const formatColumn = roles[mode]!.column;
        const formatStr = formatColumn.format || "";

        // Compute available SVG box. Use viewport size minus card head/padding
        // approximation. Keep responsive via CSS.
        const w = Math.max(80, viewport.width - 16);   // 6px host pad + 8 buffer
        const h = Math.max(140, Math.min(viewport.height - 90, viewport.height));

        const pad = { l: 50, r: 14, t: 18, b: 28 };
        const innerW = Math.max(0, w - pad.l - pad.r);
        const innerH = Math.max(0, h - pad.t - pad.b);

        const values = data.map(d => accessor(d) ?? 0);
        const rawMax = Math.max(0.001, ...values);
        const max = rawMax * 1.18;
        const bandW = innerW / Math.max(1, data.length);
        const barW = Math.max(8, Math.min(48, bandW * 0.42));

        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("class", "bars-chart-svg");
        svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
        svg.setAttribute("preserveAspectRatio", "none");

        // Defs / gradient
        const gradId = "bars-grad-" + (++GRAD_COUNTER);
        const defs = document.createElementNS(SVG_NS, "defs");
        const grad = document.createElementNS(SVG_NS, "linearGradient");
        grad.setAttribute("id", gradId);
        grad.setAttribute("x1", "0");
        grad.setAttribute("x2", "0");
        grad.setAttribute("y1", "0");
        grad.setAttribute("y2", "1");
        const stop1 = document.createElementNS(SVG_NS, "stop");
        stop1.setAttribute("offset", "0%");
        stop1.setAttribute("stop-color", "#6366F1");
        const stop2 = document.createElementNS(SVG_NS, "stop");
        stop2.setAttribute("offset", "100%");
        stop2.setAttribute("stop-color", "#818CF8");
        grad.appendChild(stop1);
        grad.appendChild(stop2);
        defs.appendChild(grad);
        svg.appendChild(defs);

        // Gridlines + Y ticks
        for (const r of [0, 0.25, 0.5, 0.75, 1]) {
            const v = max * r;
            const y = pad.t + (1 - r) * innerH;
            const line = document.createElementNS(SVG_NS, "line");
            line.setAttribute("class", "bars-gridline");
            line.setAttribute("x1", String(pad.l));
            line.setAttribute("x2", String(w - pad.r));
            line.setAttribute("y1", String(y));
            line.setAttribute("y2", String(y));
            line.setAttribute("stroke-dasharray", "2 4");
            svg.appendChild(line);

            const text = document.createElementNS(SVG_NS, "text");
            text.setAttribute("class", "bars-axis-tick");
            text.setAttribute("x", String(pad.l - 8));
            text.setAttribute("y", String(y));
            text.setAttribute("text-anchor", "end");
            text.setAttribute("dominant-baseline", "middle");
            text.textContent = this.formatNumber(v, formatStr);
            svg.appendChild(text);
        }

        // Bars
        this.barEls = [];
        for (let i = 0; i < data.length; i++) {
            const d = data[i];
            const v = accessor(d);
            const bx = pad.l + bandW * i + (bandW - barW) / 2;

            // Track (full slot)
            const track = document.createElementNS(SVG_NS, "rect");
            track.setAttribute("x", bx.toFixed(2));
            track.setAttribute("y", String(pad.t));
            track.setAttribute("width", barW.toFixed(2));
            track.setAttribute("height", String(innerH));
            track.setAttribute("rx", "6");
            track.setAttribute("fill", "rgba(15,23,42,0.03)");
            svg.appendChild(track);

            // Foreground bar
            if (v != null && v > 0) {
                const bh = (v / max) * innerH;
                const by = pad.t + innerH - bh;

                const bar = document.createElementNS(SVG_NS, "rect");
                bar.setAttribute("class", "bars-bar");
                bar.setAttribute("x", bx.toFixed(2));
                bar.setAttribute("y", by.toFixed(2));
                bar.setAttribute("width", barW.toFixed(2));
                bar.setAttribute("height", bh.toFixed(2));
                bar.setAttribute("rx", "6");
                bar.setAttribute("fill", `url(#${gradId})`);
                bar.setAttribute("opacity", "0.92");
                svg.appendChild(bar);

                // Value label above bar
                const label = document.createElementNS(SVG_NS, "text");
                label.setAttribute("class", "bars-value-label");
                label.setAttribute("x", (bx + barW / 2).toFixed(2));
                label.setAttribute("y", (by - 5).toFixed(2));
                label.setAttribute("text-anchor", "middle");
                label.textContent = this.formatNumber(v, formatStr);
                svg.appendChild(label);

                // Hover + click hit zone — covers the whole band so tooltips
                // trigger when users hover anywhere in the column slot.
                const hit = document.createElementNS(SVG_NS, "rect");
                hit.setAttribute("x", String(pad.l + bandW * i));
                hit.setAttribute("y", String(pad.t));
                hit.setAttribute("width", bandW.toFixed(2));
                hit.setAttribute("height", String(innerH));
                hit.setAttribute("fill", "transparent");
                hit.style.cursor = "pointer";
                this.wireBarInteraction(hit, bar, d, i);
                svg.appendChild(hit);

                this.barEls.push(bar);
            } else {
                this.barEls.push(track); // placeholder so indices line up
            }

            // Category label below
            const cat = document.createElementNS(SVG_NS, "text");
            cat.setAttribute("class", "bars-axis-tick bars-cat-label");
            cat.setAttribute("x", (bx + barW / 2).toFixed(2));
            cat.setAttribute("y", String(pad.t + innerH + 18));
            cat.setAttribute("text-anchor", "middle");
            cat.textContent = d.name || "—";
            svg.appendChild(cat);
        }

        wrap.appendChild(svg);
        return wrap;
    }

    private wireBarInteraction(
        hit: SVGElement,
        bar: SVGElement,
        d: BarData,
        idx: number,
    ): void {
        hit.addEventListener("mouseenter", () => {
            bar.setAttribute("opacity", "1");
            this.showTooltip(d);
        });
        hit.addEventListener("mousemove", (ev) => {
            this.positionTooltip(ev as MouseEvent);
        });
        hit.addEventListener("mouseleave", () => {
            bar.setAttribute("opacity", "0.92");
            this.hideTooltip();
        });
        hit.addEventListener("click", (ev) => {
            ev.stopPropagation();
            const multi = (ev as MouseEvent).ctrlKey || (ev as MouseEvent).metaKey;
            const selId = this.barSelIds[idx];
            if (selId) {
                this.selectionManager.select(selId, multi).then(() => this.applyDim());
            }
        });
    }

    private showTooltip(d: BarData): void {
        if (!this.tooltipEl || !this.cached) return;
        const tt = this.tooltipEl;
        while (tt.firstChild) tt.removeChild(tt.firstChild);

        const head = document.createElement("h6");
        head.textContent = d.name || "—";
        tt.appendChild(head);

        const { roles } = this.cached;
        const addRow = (label: string, raw: number | null, format: string | undefined) => {
            const row = document.createElement("div");
            row.className = "tt-row";
            const lbl = document.createElement("span");
            lbl.className = "tt-lbl";
            const swatch = document.createElement("span");
            swatch.className = "tt-swatch";
            lbl.appendChild(swatch);
            lbl.appendChild(document.createTextNode(label));
            row.appendChild(lbl);
            const val = document.createElement("span");
            val.className = "tt-val";
            val.textContent = this.formatNumber(raw, format);
            row.appendChild(val);
            tt.appendChild(row);
        };

        if (roles.sales)  addRow("Sales",  d.sales,  roles.sales.column.format);
        if (roles.profit) addRow("Profit", d.profit, roles.profit.column.format);
        if (roles.units)  addRow("Units",  d.units,  roles.units.column.format);

        tt.style.display = "";
    }

    private positionTooltip(ev: MouseEvent): void {
        if (!this.tooltipEl) return;
        const card = this.tooltipEl.parentElement;
        if (!card) return;
        const rect = card.getBoundingClientRect();
        const x = ev.clientX - rect.left + 14;
        const y = ev.clientY - rect.top - 12;

        const ttW = this.tooltipEl.offsetWidth || 160;
        const ttH = this.tooltipEl.offsetHeight || 80;
        const maxX = rect.width - ttW - 6;
        const maxY = rect.height - ttH - 6;

        this.tooltipEl.style.left = Math.max(6, Math.min(maxX, x)).toFixed(0) + "px";
        this.tooltipEl.style.top  = Math.max(6, Math.min(maxY, y)).toFixed(0) + "px";
    }

    private hideTooltip(): void {
        if (this.tooltipEl) this.tooltipEl.style.display = "none";
    }

    private applyDim(): void {
        const selected = this.selectionManager.getSelectionIds() as ISelectionId[];
        const hasSelection = selected.length > 0;
        for (let i = 0; i < this.barEls.length; i++) {
            const el = this.barEls[i];
            if (!el || !el.classList.contains("bars-bar")) continue;
            if (!hasSelection) {
                el.classList.remove("dimmed", "selected");
                el.setAttribute("opacity", "0.92");
                continue;
            }
            const isMine = selected.some(s => s.equals(this.barSelIds[i]));
            el.classList.toggle("selected", isMine);
            el.classList.toggle("dimmed", !isMine);
            el.setAttribute("opacity", isMine ? "1" : "0.32");
        }
    }
}
