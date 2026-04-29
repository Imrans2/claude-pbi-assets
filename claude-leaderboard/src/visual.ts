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

const AVATAR_PALETTE = [
    "#6366F1", "#14B8A6", "#F59E0B", "#EC4899",
    "#0EA5E9", "#84CC16", "#A855F7", "#F43F5E",
    "#10B981", "#3B82F6", "#DC2D4A", "#0E1525",
];

interface RoleSlot {
    role: "rep" | "territory" | "sales" | "margin" | "target" | "trend";
    column: DataViewMetadataColumn;
    index: number;
}

interface ParsedRow {
    rep: string;
    territory: string;
    sales: number | null;
    margin: number | null;
    target: number | null;
    trend: number | null;
    tableRowIndex: number;
}

interface RoleMap {
    rep?: RoleSlot;
    territory?: RoleSlot;
    sales?: RoleSlot;
    margin?: RoleSlot;
    target?: RoleSlot;
    trend?: RoleSlot;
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
        this.target.classList.add("leader-host");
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

            if (!dv || !dv.table || !dv.table.columns || !dv.table.rows) {
                this.renderEmpty("Bind a Rep field and at least one measure to begin.");
                return;
            }

            const roles = this.scanRoles(dv);
            const measureCount = ["sales", "margin", "target", "trend"]
                .filter(r => (roles as Record<string, RoleSlot | undefined>)[r] != null).length;

            if (!roles.rep || measureCount === 0) {
                this.renderEmpty("Bind a Rep field and at least one measure to begin.");
                return;
            }

            const rows = this.parseRows(dv, roles);
            const sortedRows = this.applySort(rows, dv, roles);

            this.rowSelIds = sortedRows.map(r =>
                this.host.createSelectionIdBuilder()
                    .withTable(dv.table, r.tableRowIndex)
                    .createSelectionId()
            );

            const card = this.buildCard(sortedRows, roles);
            this.target.appendChild(card);
            this.applyDim();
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
            if (r["rep"] && !out.rep) out.rep = { role: "rep", column: col, index: i };
            else if (r["territory"] && !out.territory) out.territory = { role: "territory", column: col, index: i };
            else if (r["sales"] && !out.sales) out.sales = { role: "sales", column: col, index: i };
            else if (r["margin"] && !out.margin) out.margin = { role: "margin", column: col, index: i };
            else if (r["target"] && !out.target) out.target = { role: "target", column: col, index: i };
            else if (r["trend"] && !out.trend) out.trend = { role: "trend", column: col, index: i };
        }
        return out;
    }

    private parseRows(dv: DataView, roles: RoleMap): ParsedRow[] {
        const out: ParsedRow[] = [];
        for (let r = 0; r < dv.table.rows.length; r++) {
            const tuple = dv.table.rows[r];
            out.push({
                rep: roles.rep ? String(tuple[roles.rep.index] ?? "") : "",
                territory: roles.territory ? String(tuple[roles.territory.index] ?? "") : "",
                sales: roles.sales ? this.toNumber(tuple[roles.sales.index]) : null,
                margin: roles.margin ? this.toNumber(tuple[roles.margin.index]) : null,
                target: roles.target ? this.toNumber(tuple[roles.target.index]) : null,
                trend: roles.trend ? this.toNumber(tuple[roles.trend.index]) : null,
                tableRowIndex: r,
            });
        }
        return out;
    }

    private applySort(rows: ParsedRow[], dv: DataView, roles: RoleMap): ParsedRow[] {
        // Honour PBI's column sort if any column has it set.
        const sortedCol = dv.table.columns.find(c => c.sort != null);
        if (sortedCol) return rows;

        // Otherwise pick the first bound measure in the design column order
        // (sales > margin > target > trend) and sort desc.
        const order: Array<keyof RoleMap> = ["sales", "margin", "target", "trend"];
        for (const k of order) {
            if (roles[k]) {
                const key = k as "sales" | "margin" | "target" | "trend";
                return [...rows].sort((a, b) => {
                    const av = a[key] ?? -Infinity;
                    const bv = b[key] ?? -Infinity;
                    return bv - av;
                });
            }
        }
        return rows;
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

    private percentValue(raw: number | null, format?: string): number | null {
        // Returns the percent number (e.g. 98.0, 12.5) regardless of whether
        // PBI stored it as fraction (0.98 with % format) or whole (98).
        if (raw == null) return null;
        const isPct = (format || "").indexOf("%") >= 0;
        return isPct ? raw * 100 : raw;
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

    // --------------------------------------------------------------- avatar

    private initialsFor(name: string): string {
        const trimmed = (name || "").trim();
        if (!trimmed) return "??";
        const parts = trimmed.split(/\s+/).filter(Boolean);
        if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
        return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }

    private avatarColourFor(name: string): string {
        let h = 0;
        const s = name || "";
        for (let i = 0; i < s.length; i++) {
            h = ((h << 5) - h) + s.charCodeAt(i);
            h |= 0;
        }
        return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
    }

    // --------------------------------------------------------------- render

    private renderEmpty(msg: string): void {
        const el = document.createElement("div");
        el.className = "leader-empty";
        el.textContent = msg;
        this.target.appendChild(el);
    }

    private buildCard(rows: ParsedRow[], roles: RoleMap): HTMLElement {
        const c = this.settings.cardSettings;

        const card = document.createElement("div");
        card.className = "leader-card";

        // Head
        const head = document.createElement("div");
        head.className = "leader-head";
        const titleWrap = document.createElement("div");

        const title = document.createElement("h3");
        title.className = "leader-title";
        title.textContent = (c.title.value || "Top Salespeople").trim() || "Top Salespeople";
        titleWrap.appendChild(title);

        if (c.showSubtitle.value) {
            const sub = document.createElement("p");
            sub.className = "leader-sub";
            sub.textContent = (c.subtitle.value || "").trim();
            titleWrap.appendChild(sub);
        }
        head.appendChild(titleWrap);
        card.appendChild(head);

        // Build dynamic grid template based on which measures are bound.
        const cols: string[] = ["22px", "minmax(160px, 1.6fr)"];
        if (roles.sales)  cols.push("minmax(70px, 1fr)");
        if (roles.margin) cols.push("minmax(70px, 1fr)");
        if (roles.target) cols.push("minmax(110px, 1.4fr)");
        if (roles.trend)  cols.push("70px");
        const gridTemplate = cols.join(" ");

        // Table wrapper (scrolls vertically)
        const wrap = document.createElement("div");
        wrap.className = "leader-table";

        // Header row
        const headerRow = document.createElement("div");
        headerRow.className = "leader-tr leader-th";
        headerRow.style.gridTemplateColumns = gridTemplate;

        headerRow.appendChild(this.makeHeaderCell(""));
        headerRow.appendChild(this.makeHeaderCell("Rep"));
        if (roles.sales)  headerRow.appendChild(this.makeHeaderCell(roles.sales.column.displayName || "Sales"));
        if (roles.margin) headerRow.appendChild(this.makeHeaderCell(roles.margin.column.displayName || "Margin"));
        if (roles.target) headerRow.appendChild(this.makeHeaderCell(roles.target.column.displayName || "Target"));
        if (roles.trend) {
            const t = this.makeHeaderCell(roles.trend.column.displayName || "Trend");
            t.style.textAlign = "right";
            headerRow.appendChild(t);
        }
        wrap.appendChild(headerRow);

        // Body
        const body = document.createElement("div");
        body.className = "leader-body";

        this.rowEls = [];
        for (let i = 0; i < rows.length; i++) {
            const r = rows[i];
            const tr = document.createElement("div");
            tr.className = "leader-tr leader-row-clickable";
            tr.style.gridTemplateColumns = gridTemplate;

            // Rank
            const rankClass = i === 0 ? "top1" : i === 1 ? "top2" : i === 2 ? "top3" : "";
            const rank = document.createElement("div");
            rank.className = "leader-rank" + (rankClass ? " " + rankClass : "");
            rank.textContent = String(i + 1);
            tr.appendChild(rank);

            // Person
            const person = document.createElement("div");
            person.className = "leader-person";
            const avatar = document.createElement("div");
            avatar.className = "leader-avatar";
            avatar.style.background = this.avatarColourFor(r.rep);
            avatar.textContent = this.initialsFor(r.rep);
            person.appendChild(avatar);
            const meta = document.createElement("div");
            meta.className = "leader-meta";
            const nameEl = document.createElement("div");
            nameEl.className = "leader-name";
            nameEl.textContent = r.rep || "—";
            meta.appendChild(nameEl);
            if (r.territory) {
                const terr = document.createElement("div");
                terr.className = "leader-territory";
                terr.textContent = r.territory;
                meta.appendChild(terr);
            }
            person.appendChild(meta);
            tr.appendChild(person);

            // Sales
            if (roles.sales) {
                const cell = document.createElement("div");
                cell.className = "leader-num";
                cell.textContent = this.formatNumber(r.sales, roles.sales.column.format);
                tr.appendChild(cell);
            }

            // Margin
            if (roles.margin) {
                const cell = document.createElement("div");
                cell.className = "leader-num";
                cell.textContent = this.formatNumber(r.margin, roles.margin.column.format);
                tr.appendChild(cell);
            }

            // Target progress bar
            if (roles.target) {
                const cell = document.createElement("div");
                cell.className = "leader-target";

                const barWrap = document.createElement("div");
                barWrap.className = "leader-target-bar";
                const fill = document.createElement("span");
                const pct = this.percentValue(r.target, roles.target.column.format);
                if (pct != null) {
                    fill.style.width = Math.max(0, Math.min(100, pct)).toFixed(1) + "%";
                    fill.style.background =
                        pct >= 100 ? "#0E9F6E" :
                        pct >= 85  ? "#6366F1" :
                                     "#F59E0B";
                } else {
                    fill.style.width = "0%";
                }
                barWrap.appendChild(fill);
                cell.appendChild(barWrap);

                const num = document.createElement("span");
                num.className = "leader-target-num";
                num.textContent = pct != null ? pct.toFixed(0) + "% of target" : "—";
                cell.appendChild(num);

                tr.appendChild(cell);
            }

            // Trend
            if (roles.trend) {
                const cell = document.createElement("div");
                cell.className = "leader-trend";
                const pct = this.percentValue(r.trend, roles.trend.column.format);
                if (pct == null) {
                    cell.textContent = "—";
                    cell.style.color = "#8A91A1";
                } else {
                    cell.classList.add(pct >= 0 ? "pos" : "neg");
                    const arrow = document.createElement("span");
                    arrow.className = "leader-arrow";
                    arrow.textContent = pct >= 0 ? "▲" : "▼";
                    cell.appendChild(arrow);
                    const num = document.createElement("span");
                    num.textContent = Math.abs(pct).toFixed(1) + "%";
                    cell.appendChild(num);
                }
                tr.appendChild(cell);
            }

            // Cross-filter wiring
            const selId = this.rowSelIds[i];
            tr.addEventListener("click", (ev) => {
                ev.stopPropagation();
                const multi = ev.ctrlKey || ev.metaKey;
                this.selectionManager.select(selId, multi).then(() => this.applyDim());
            });

            this.rowEls.push(tr);
            body.appendChild(tr);
        }

        wrap.appendChild(body);
        card.appendChild(wrap);
        return card;
    }

    private makeHeaderCell(text: string): HTMLElement {
        const span = document.createElement("span");
        span.textContent = text;
        return span;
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
