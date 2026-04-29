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

// 12-colour palette from the design's chart palette + a few siblings.
const BADGE_PALETTE = [
    "#6366F1", "#14B8A6", "#F59E0B", "#EC4899",
    "#0EA5E9", "#84CC16", "#A855F7", "#F43F5E",
    "#10B981", "#3B82F6", "#DC2D4A", "#0E1525",
];

interface ColumnSlot {
    role: "region" | "subRegion" | "bar" | "trailing";
    column: DataViewMetadataColumn;
    index: number;       // index into row tuple
    barIndex?: number;   // 0..3 for bar columns, in bind order
}

interface ParsedRow {
    region: string;
    subRegion: string;
    bars: Array<{ raw: number | null; formatted: string }>;
    trailing: { raw: number | null; formatted: string } | null;
    tableRowIndex: number;
}

export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost;
    private target: HTMLElement;
    private formattingSettingsService: FormattingSettingsService;
    private settings: VisualFormattingSettingsModel;
    private selectionManager: ISelectionManager;
    private rowEls: HTMLElement[] = [];
    private rowSelIds: ISelectionId[] = [];

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.target = options.element;
        this.target.classList.add("region-host");
        this.formattingSettingsService = new FormattingSettingsService();
        this.selectionManager = this.host.createSelectionManager();

        // Click empty area inside the visual to clear selection.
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

            if (!dv || !dv.table || !dv.table.columns || !dv.table.rows) {
                this.renderEmpty("Drag a Region grouping field and at least one Bar Value measure to begin.");
                return;
            }

            const slots = this.scanColumns(dv);
            const barSlots = slots.filter(s => s.role === "bar").sort((a, b) => (a.barIndex ?? 0) - (b.barIndex ?? 0));

            if (!slots.find(s => s.role === "region") || barSlots.length === 0) {
                this.renderEmpty("Drag a Region grouping field and at least one Bar Value measure to begin.");
                return;
            }

            const rows = this.parseRows(dv, slots, barSlots);
            const sortedRows = this.applySort(rows, dv, barSlots);
            const cap = Math.max(1, Math.floor(this.settings.cardSettings.rowCap.value || 12));

            // Build a stable selectionId per row using its original (unsorted) row index.
            this.rowSelIds = sortedRows.map(r =>
                this.host.createSelectionIdBuilder()
                    .withTable(dv.table, r.tableRowIndex)
                    .createSelectionId()
            );

            const card = this.buildCard(sortedRows, slots, barSlots, cap);
            this.target.appendChild(card);
            this.applyDim();
        } catch (e) {
            this.renderEmpty("Error: " + String(e));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.settings);
    }

    // --------------------------------------------------------------- parsing

    private scanColumns(dv: DataView): ColumnSlot[] {
        const out: ColumnSlot[] = [];
        let barIdx = 0;
        for (let i = 0; i < dv.table.columns.length; i++) {
            const col = dv.table.columns[i];
            const r = col.roles || {};
            if (r["region"]) out.push({ role: "region", column: col, index: i });
            else if (r["subRegion"]) out.push({ role: "subRegion", column: col, index: i });
            else if (r["barValues"]) out.push({ role: "bar", column: col, index: i, barIndex: barIdx++ });
            else if (r["trailingMetric"]) out.push({ role: "trailing", column: col, index: i });
        }
        return out;
    }

    private parseRows(dv: DataView, slots: ColumnSlot[], barSlots: ColumnSlot[]): ParsedRow[] {
        const regionSlot = slots.find(s => s.role === "region");
        const subSlot = slots.find(s => s.role === "subRegion");
        const trailSlot = slots.find(s => s.role === "trailing");
        const out: ParsedRow[] = [];
        for (let r = 0; r < dv.table.rows.length; r++) {
            const tuple = dv.table.rows[r];
            const region = regionSlot ? String(tuple[regionSlot.index] ?? "") : "";
            const subRegion = subSlot ? String(tuple[subSlot.index] ?? "") : "";
            const bars = barSlots.map(s => {
                const raw = this.toNumber(tuple[s.index]);
                return { raw, formatted: this.formatValue(raw, s.column.format) };
            });
            const trailing = trailSlot
                ? (() => {
                    const raw = this.toNumber(tuple[trailSlot.index]);
                    return { raw, formatted: this.formatDelta(raw, trailSlot.column.format) };
                })()
                : null;
            out.push({ region, subRegion, bars, trailing, tableRowIndex: r });
        }
        return out;
    }

    private applySort(rows: ParsedRow[], dv: DataView, barSlots: ColumnSlot[]): ParsedRow[] {
        // Honour PBI's column sort if any column has sort metadata; else sort by first bar desc.
        const sortedCol = dv.table.columns.find(c => c.sort != null);
        if (sortedCol) return rows; // PBI already ordered
        if (barSlots.length === 0) return rows;
        return [...rows].sort((a, b) => {
            const av = a.bars[0]?.raw ?? -Infinity;
            const bv = b.bars[0]?.raw ?? -Infinity;
            return bv - av;
        });
    }

    private toNumber(v: powerbi.PrimitiveValue | undefined): number | null {
        if (v == null) return null;
        const n = Number(v);
        return Number.isFinite(n) ? n : null;
    }

    // --------------------------------------------------------------- format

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

    private formatDelta(value: number | null, format?: string): string {
        if (value == null) return "—";
        const f = format || "";
        const isPct = f.indexOf("%") >= 0;
        const pctValue = isPct ? value * 100 : value;
        return (pctValue >= 0 ? "+" : "") + pctValue.toFixed(1) + "%";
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

    // --------------------------------------------------------------- badge

    private badgeCodeFor(name: string): string {
        const trimmed = (name || "").trim();
        if (!trimmed) return "??";
        const words = trimmed.split(/\s+/).filter(Boolean);
        if (words.length === 1) return trimmed.substring(0, 2).toUpperCase();
        return (words[0][0] + words[1][0]).toUpperCase();
    }

    private badgeColourFor(name: string): string {
        // Stable hash of the region name → palette index.
        let h = 0;
        const s = name || "";
        for (let i = 0; i < s.length; i++) {
            h = ((h << 5) - h) + s.charCodeAt(i);
            h |= 0;
        }
        const idx = Math.abs(h) % BADGE_PALETTE.length;
        return BADGE_PALETTE[idx];
    }

    // --------------------------------------------------------------- render

    private renderEmpty(msg: string): void {
        const el = document.createElement("div");
        el.className = "region-empty";
        el.textContent = msg;
        this.target.appendChild(el);
    }

    private buildCard(
        rows: ParsedRow[],
        slots: ColumnSlot[],
        barSlots: ColumnSlot[],
        cap: number,
    ): HTMLElement {
        const card = document.createElement("div");
        card.className = "region-card";

        const head = document.createElement("div");
        head.className = "region-head";

        const titleWrap = document.createElement("div");
        const title = document.createElement("h3");
        title.className = "region-title";
        title.textContent = (this.settings.cardSettings.title.value || "Regional Performance").trim() || "Regional Performance";
        titleWrap.appendChild(title);

        if (this.settings.cardSettings.showSubtitle.value) {
            const sub = document.createElement("p");
            sub.className = "region-sub";
            const subOverride = (this.settings.cardSettings.subtitle.value || "").trim();
            if (subOverride) {
                sub.textContent = subOverride;
            } else {
                const labels: string[] = [];
                for (const b of barSlots) labels.push(b.column.displayName);
                const trail = slots.find(s => s.role === "trailing");
                if (trail) labels.push(trail.column.displayName);
                sub.textContent = labels.join(" · ");
            }
            titleWrap.appendChild(sub);
        }

        head.appendChild(titleWrap);
        card.appendChild(head);

        // Build the grid template based on column count.
        // Columns: region (1.4fr) | bar1..barN (1fr each) | trailing? (70px)
        const trailSlot = slots.find(s => s.role === "trailing");
        const cols: string[] = ["minmax(140px, 1.4fr)"];
        for (let i = 0; i < barSlots.length; i++) cols.push("minmax(80px, 1fr)");
        if (trailSlot) cols.push("70px");
        const gridTemplate = cols.join(" ");

        // Header row
        const tableWrap = document.createElement("div");
        tableWrap.className = "region-table";

        const headerRow = document.createElement("div");
        headerRow.className = "region-tr region-th";
        headerRow.style.gridTemplateColumns = gridTemplate;
        headerRow.appendChild(this.makeHeaderCell("Region"));
        for (const b of barSlots) headerRow.appendChild(this.makeHeaderCell(b.column.displayName));
        if (trailSlot) {
            const cell = this.makeHeaderCell(trailSlot.column.displayName);
            cell.style.textAlign = "right";
            headerRow.appendChild(cell);
        }
        tableWrap.appendChild(headerRow);

        // Body
        const body = document.createElement("div");
        body.className = "region-body";
        body.style.maxHeight = `calc(${cap} * 38px)`; // ~38px per row

        // Compute per-bar max for scaling
        const barMaxes = barSlots.map((_, idx) =>
            Math.max(0, ...rows.map(r => Math.abs(r.bars[idx]?.raw ?? 0))),
        );

        const barColours = [
            this.settings.barsSettings.color1.value.value || "#6366F1",
            this.settings.barsSettings.color2.value.value || "#14B8A6",
            this.settings.barsSettings.color3.value.value || "#F59E0B",
            this.settings.barsSettings.color4.value.value || "#EC4899",
        ];

        this.rowEls = [];
        for (let rowIdx = 0; rowIdx < rows.length; rowIdx++) {
            const r = rows[rowIdx];
            const tr = document.createElement("div");
            tr.className = "region-tr region-row-clickable";
            tr.style.gridTemplateColumns = gridTemplate;
            const selId = this.rowSelIds[rowIdx];
            tr.addEventListener("click", (ev) => {
                ev.stopPropagation();
                const multi = ev.ctrlKey || ev.metaKey;
                this.selectionManager.select(selId, multi).then(() => this.applyDim());
            });
            this.rowEls.push(tr);

            // Region cell
            const regionCell = document.createElement("div");
            regionCell.className = "region-name";

            const badge = document.createElement("div");
            badge.className = "region-flag";
            badge.style.background = this.badgeColourFor(r.region);
            badge.textContent = this.badgeCodeFor(r.region);
            regionCell.appendChild(badge);

            const meta = document.createElement("div");
            meta.className = "region-meta";
            const b = document.createElement("b");
            b.textContent = r.region || "—";
            meta.appendChild(b);
            if (r.subRegion) {
                const span = document.createElement("span");
                span.textContent = r.subRegion;
                meta.appendChild(span);
            }
            regionCell.appendChild(meta);
            tr.appendChild(regionCell);

            // Bar cells
            for (let i = 0; i < barSlots.length; i++) {
                const cell = document.createElement("div");
                cell.className = "region-bar-wrap";

                const v = document.createElement("span");
                v.className = "v";
                v.textContent = r.bars[i]?.formatted ?? "—";
                cell.appendChild(v);

                const bar = document.createElement("div");
                bar.className = "region-bar";
                const fill = document.createElement("span");
                const max = barMaxes[i] || 1;
                const pct = Math.max(0, Math.min(100, (Math.abs(r.bars[i]?.raw ?? 0) / max) * 100));
                fill.style.width = pct.toFixed(1) + "%";
                fill.style.background = barColours[i % barColours.length];
                bar.appendChild(fill);
                cell.appendChild(bar);

                tr.appendChild(cell);
            }

            // Trailing cell
            if (trailSlot && r.trailing) {
                const cell = document.createElement("div");
                cell.className = "region-yoy " + ((r.trailing.raw ?? 0) >= 0 ? "pos" : "neg");
                cell.textContent = r.trailing.formatted;
                tr.appendChild(cell);
            } else if (trailSlot) {
                const cell = document.createElement("div");
                cell.className = "region-yoy";
                cell.textContent = "—";
                tr.appendChild(cell);
            }

            body.appendChild(tr);
        }

        tableWrap.appendChild(body);
        card.appendChild(tableWrap);
        return card;
    }

    private makeHeaderCell(text: string): HTMLElement {
        const c = document.createElement("span");
        c.textContent = text;
        return c;
    }

    private applyDim(): void {
        const selected = this.selectionManager.getSelectionIds() as ISelectionId[];
        const hasSelection = selected.length > 0;
        for (let i = 0; i < this.rowEls.length; i++) {
            const el = this.rowEls[i];
            if (!hasSelection) {
                el.classList.remove("selected", "dimmed");
                continue;
            }
            const isMine = selected.some(s => s.equals(this.rowSelIds[i]));
            el.classList.toggle("selected", isMine);
            el.classList.toggle("dimmed", !isMine);
        }
    }
}
