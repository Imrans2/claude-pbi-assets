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

interface ColLeaf {
    name: string;
    leafIndex: number;
    node: DataViewMatrixNode;
}

interface RowLeaf {
    name: string;
    node: DataViewMatrixNode;
}

interface CellGrid {
    rows: RowLeaf[];
    cols: ColLeaf[];
    values: Array<Array<number | null>>; // [rowIdx][colIdx]
    rowAvg: Array<number | null>;
}

interface SelectableEl {
    el: HTMLElement;
    selId: ISelectionId;
    rowIdx: number | null;
    colIdx: number | null;
}

export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost;
    private target: HTMLElement;
    private formattingSettingsService: FormattingSettingsService;
    private settings: VisualFormattingSettingsModel;
    private selectionManager: ISelectionManager;
    private rowHeaderItems: SelectableEl[] = [];
    private colHeaderItems: SelectableEl[] = [];
    private cellItems: SelectableEl[] = [];

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.target = options.element;
        this.target.classList.add("matrix-host");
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

            if (!dv || !dv.matrix) {
                this.renderEmpty("Drag fields into Rows, Columns, and Values to see the matrix.");
                return;
            }
            const matrix = dv.matrix;
            const cols = this.collectColumnLeaves(matrix);
            const rows = this.collectRowLeaves(matrix);

            if (cols.length === 0 || rows.length === 0 || !matrix.valueSources?.length) {
                this.renderEmpty("Drag fields into Rows, Columns, and Values to see the matrix.");
                return;
            }

            const grid = this.buildGrid(rows, cols);
            const { min, max } = this.computeMinMax(grid);
            const format = matrix.valueSources[0]?.format;

            const rowLevels = matrix.rows?.levels || [];
            const colLevels = matrix.columns?.levels || [];

            const card = this.buildCard(grid, min, max, format, rowLevels, colLevels);
            this.target.appendChild(card);
            this.applyDim();
        } catch (e) {
            this.renderEmpty("Error: " + String(e));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.settings);
    }

    // -------------------------------------------------------- matrix walking

    private collectColumnLeaves(matrix: DataViewMatrix): ColLeaf[] {
        const out: ColLeaf[] = [];
        let counter = 0;
        const walk = (n: DataViewMatrixNode) => {
            const children = n.children;
            if (!children || children.length === 0) {
                out.push({ name: this.nodeName(n), leafIndex: counter++, node: n });
                return;
            }
            for (const c of children) walk(c);
        };
        if (matrix.columns?.root?.children) {
            for (const c of matrix.columns.root.children) walk(c);
        }
        return out;
    }

    private collectRowLeaves(matrix: DataViewMatrix): RowLeaf[] {
        const out: RowLeaf[] = [];
        const walk = (n: DataViewMatrixNode) => {
            const children = n.children;
            if (!children || children.length === 0) {
                out.push({ name: this.nodeName(n), node: n });
                return;
            }
            for (const c of children) walk(c);
        };
        if (matrix.rows?.root?.children) {
            for (const c of matrix.rows.root.children) walk(c);
        }
        return out;
    }

    private nodeName(n: DataViewMatrixNode): string {
        if (n.value == null) return "";
        return String(n.value);
    }

    private buildGrid(rows: RowLeaf[], cols: ColLeaf[]): CellGrid {
        const values: Array<Array<number | null>> = [];
        const rowAvg: Array<number | null> = [];
        for (const row of rows) {
            const cells: Array<number | null> = [];
            let sum = 0;
            let n = 0;
            for (const col of cols) {
                const v = this.cellValue(row.node, col.leafIndex);
                cells.push(v);
                if (v != null && Number.isFinite(v)) {
                    sum += v;
                    n++;
                }
            }
            values.push(cells);
            rowAvg.push(n > 0 ? sum / n : null);
        }
        return { rows, cols, values, rowAvg };
    }

    private cellValue(rowLeaf: DataViewMatrixNode, colLeafIdx: number): number | null {
        const cells = rowLeaf.values as { [k: number]: { value: powerbi.PrimitiveValue } } | undefined;
        if (!cells) return null;
        const cell = cells[colLeafIdx];
        if (!cell || cell.value == null) return null;
        const n = Number(cell.value);
        return Number.isFinite(n) ? n : null;
    }

    private computeMinMax(grid: CellGrid): { min: number; max: number } {
        let min = Infinity;
        let max = -Infinity;
        for (const row of grid.values) {
            for (const v of row) {
                if (v == null || !Number.isFinite(v)) continue;
                if (v < min) min = v;
                if (v > max) max = v;
            }
        }
        if (!Number.isFinite(min) || !Number.isFinite(max)) {
            return { min: 0, max: 1 };
        }
        if (min === max) {
            // Avoid divide-by-zero — give a tiny range so all cells render at mid intensity.
            return { min: min - 0.5, max: max + 0.5 };
        }
        return { min, max };
    }

    // -------------------------------------------------------- format / colour

    private formatValue(value: number | null, format?: string): string {
        if (value == null || !Number.isFinite(value)) return "—";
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

    private hexToRgb(hex: string): [number, number, number] {
        const m = /^#?([0-9a-f]{6})$/i.exec((hex || "").trim());
        if (!m) return [20, 184, 166]; // teal default
        const n = parseInt(m[1], 16);
        return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
    }

    private heatBg(t: number, rgb: [number, number, number]): string {
        const clamped = Math.max(0, Math.min(1, t));
        const alpha = 0.08 + clamped * 0.30;
        return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
    }

    private heatTextColour(t: number, rgb: [number, number, number]): string {
        // Darker on darker — text intensifies with cell intensity.
        // High band (top 25%) -> 60% darkened version of the heat colour
        // Mid band (40-75%)   -> ink-1
        // Low band (<40%)     -> ink-3
        if (t >= 0.75) {
            const darken = (c: number) => Math.round(c * 0.6);
            return `rgb(${darken(rgb[0])}, ${darken(rgb[1])}, ${darken(rgb[2])})`;
        }
        if (t >= 0.40) return "#0E1525";
        return "#5E6677";
    }

    // -------------------------------------------------------- render

    private renderEmpty(msg: string): void {
        const el = document.createElement("div");
        el.className = "matrix-empty";
        el.textContent = msg;
        this.target.appendChild(el);
    }

    private buildCard(
        grid: CellGrid,
        min: number,
        max: number,
        format: string | undefined,
        rowLevels: powerbi.DataViewHierarchyLevel[],
        colLevels: powerbi.DataViewHierarchyLevel[],
    ): HTMLElement {
        const c = this.settings.cardSettings;
        const heatRgb = this.hexToRgb(this.settings.heatSettings.color.value.value);
        const showAvg = !!c.showAvg.value;

        // Reset selection bookkeeping for this render.
        this.rowHeaderItems = [];
        this.colHeaderItems = [];
        this.cellItems = [];

        const rowSelIdFor = (rowIdx: number): ISelectionId =>
            this.host.createSelectionIdBuilder()
                .withMatrixNode(grid.rows[rowIdx].node, rowLevels)
                .createSelectionId();

        const colSelIdFor = (colIdx: number): ISelectionId =>
            this.host.createSelectionIdBuilder()
                .withMatrixNode(grid.cols[colIdx].node, colLevels)
                .createSelectionId();

        const cellSelIdFor = (rowIdx: number, colIdx: number): ISelectionId =>
            this.host.createSelectionIdBuilder()
                .withMatrixNode(grid.rows[rowIdx].node, rowLevels)
                .withMatrixNode(grid.cols[colIdx].node, colLevels)
                .createSelectionId();

        const wireClick = (
            el: HTMLElement,
            selId: ISelectionId,
            rowIdx: number | null,
            colIdx: number | null,
            bucket: SelectableEl[],
        ) => {
            const item: SelectableEl = { el, selId, rowIdx, colIdx };
            bucket.push(item);
            el.classList.add("matrix-clickable");
            el.addEventListener("click", (ev) => {
                ev.stopPropagation();
                const multi = ev.ctrlKey || ev.metaKey;
                this.selectionManager.select(selId, multi).then(() => this.applyDim());
            });
        };

        const card = document.createElement("div");
        card.className = "matrix-card";

        // -- Head
        const head = document.createElement("div");
        head.className = "matrix-head";

        const title = document.createElement("h3");
        title.className = "matrix-title";
        title.textContent = (c.title.value || "Profitability Matrix").trim() || "Profitability Matrix";
        head.appendChild(title);

        if (c.showSubtitle.value) {
            const sub = document.createElement("p");
            sub.className = "matrix-sub";
            sub.textContent = (c.subtitle.value || "").trim();
            head.appendChild(sub);
        }
        card.appendChild(head);

        // -- Scrollable table wrapper
        const wrap = document.createElement("div");
        wrap.className = "matrix-scroll";

        const table = document.createElement("table");
        table.className = "matrix-table";

        // Header row
        const thead = document.createElement("thead");
        const trH = document.createElement("tr");
        const thRow = document.createElement("th");
        thRow.textContent = ""; // first column header — leave blank to match design (row name column)
        trH.appendChild(thRow);
        for (let cIdx = 0; cIdx < grid.cols.length; cIdx++) {
            const col = grid.cols[cIdx];
            const th = document.createElement("th");
            th.textContent = col.name || "—";
            wireClick(th, colSelIdFor(cIdx), null, cIdx, this.colHeaderItems);
            trH.appendChild(th);
        }
        if (showAvg) {
            const thAvg = document.createElement("th");
            thAvg.textContent = "Avg.";
            trH.appendChild(thAvg);
        }
        thead.appendChild(trH);
        table.appendChild(thead);

        // Body
        const tbody = document.createElement("tbody");
        const range = max - min;
        for (let i = 0; i < grid.rows.length; i++) {
            const tr = document.createElement("tr");

            const tdName = document.createElement("td");
            tdName.className = "matrix-row-name";
            tdName.textContent = grid.rows[i].name || "—";
            wireClick(tdName, rowSelIdFor(i), i, null, this.rowHeaderItems);
            tr.appendChild(tdName);

            for (let j = 0; j < grid.cols.length; j++) {
                const td = document.createElement("td");
                td.className = "matrix-cell";
                const v = grid.values[i][j];
                const span = document.createElement("span");
                span.className = "heat";
                if (v == null) {
                    span.textContent = "—";
                    span.style.background = "transparent";
                    span.style.color = "#B5BAC6";
                } else {
                    const t = (v - min) / range;
                    span.textContent = this.formatValue(v, format);
                    span.style.background = this.heatBg(t, heatRgb);
                    span.style.color = this.heatTextColour(t, heatRgb);
                }
                td.appendChild(span);
                wireClick(td, cellSelIdFor(i, j), i, j, this.cellItems);
                tr.appendChild(td);
            }

            if (showAvg) {
                const td = document.createElement("td");
                td.className = "matrix-cell matrix-avg";
                const span = document.createElement("span");
                span.className = "heat";
                span.style.background = "transparent";
                span.style.color = "#0E1525";
                span.style.fontWeight = "700";
                const avg = grid.rowAvg[i];
                span.textContent = avg != null ? this.formatValue(avg, format) : "—";
                td.appendChild(span);
                tr.appendChild(td);
            }

            tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        wrap.appendChild(table);
        card.appendChild(wrap);

        return card;
    }

    private applyDim(): void {
        const selected = this.selectionManager.getSelectionIds() as ISelectionId[];
        const hasSelection = selected.length > 0;

        // Determine which rows / cols / cells are part of the active selection set
        // so that we can keep all the pieces of an intersection visually crisp.
        const selectedRowIdxs = new Set<number>();
        const selectedColIdxs = new Set<number>();
        const selectedCellKeys = new Set<string>();

        for (const sel of selected) {
            for (const item of this.rowHeaderItems) {
                if (sel.equals(item.selId) && item.rowIdx != null) selectedRowIdxs.add(item.rowIdx);
            }
            for (const item of this.colHeaderItems) {
                if (sel.equals(item.selId) && item.colIdx != null) selectedColIdxs.add(item.colIdx);
            }
            for (const item of this.cellItems) {
                if (sel.equals(item.selId) && item.rowIdx != null && item.colIdx != null) {
                    selectedCellKeys.add(item.rowIdx + ":" + item.colIdx);
                }
            }
        }

        const isCellLit = (r: number, c: number): boolean => {
            if (!hasSelection) return true;
            if (selectedRowIdxs.has(r)) return true;
            if (selectedColIdxs.has(c)) return true;
            if (selectedCellKeys.has(r + ":" + c)) return true;
            return false;
        };

        for (const item of this.rowHeaderItems) {
            const lit = !hasSelection
                || (item.rowIdx != null && selectedRowIdxs.has(item.rowIdx));
            item.el.classList.toggle("dimmed", !lit);
            item.el.classList.toggle("selected", hasSelection && lit);
        }
        for (const item of this.colHeaderItems) {
            const lit = !hasSelection
                || (item.colIdx != null && selectedColIdxs.has(item.colIdx));
            item.el.classList.toggle("dimmed", !lit);
            item.el.classList.toggle("selected", hasSelection && lit);
        }
        for (const item of this.cellItems) {
            const lit = item.rowIdx != null && item.colIdx != null
                ? isCellLit(item.rowIdx, item.colIdx)
                : true;
            item.el.classList.toggle("dimmed", !lit);
        }
    }
}
