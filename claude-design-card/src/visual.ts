"use strict";

import powerbi from "powerbi-visuals-api";
import { FormattingSettingsService } from "powerbi-visuals-utils-formattingmodel";
import "./../style/visual.less";

import { VisualFormattingSettingsModel } from "./settings";
import { renderIcon, IconName } from "./icons";
import { renderSparkline } from "./sparkline";

import VisualConstructorOptions = powerbi.extensibility.visual.VisualConstructorOptions;
import VisualUpdateOptions = powerbi.extensibility.visual.VisualUpdateOptions;
import IVisual = powerbi.extensibility.visual.IVisual;
import DataView = powerbi.DataView;
import DataViewValueColumn = powerbi.DataViewValueColumn;

let GRAD_COUNTER = 0;

interface RoleScan {
    value?: DataViewValueColumn;
    previousValue?: DataViewValueColumn;
    deltaPct?: DataViewValueColumn;
    trendValue?: DataViewValueColumn;
}

export class Visual implements IVisual {
    private host: powerbi.extensibility.visual.IVisualHost;
    private target: HTMLElement;
    private formattingSettingsService: FormattingSettingsService;
    private settings: VisualFormattingSettingsModel;

    constructor(options: VisualConstructorOptions) {
        this.host = options.host;
        this.target = options.element;
        this.target.classList.add("kpi-host");
        this.formattingSettingsService = new FormattingSettingsService();
    }

    public update(options: VisualUpdateOptions): void {
        try {
            const dv: DataView | undefined = options.dataViews?.[0];

            this.settings = this.formattingSettingsService.populateFormattingSettingsModel(
                VisualFormattingSettingsModel,
                dv,
            );

            while (this.target.firstChild) this.target.removeChild(this.target.firstChild);

            if (!dv || !dv.categorical) {
                this.renderEmpty("Drag a measure into Value to begin.");
                return;
            }

            const roles = this.scanRoles(dv);
            if (!roles.value) {
                this.renderEmpty("Drag a measure into Value to begin.");
                return;
            }

            const aggMode = this.settings.cardSettings.aggregation.value.value as string;
            const valueAgg = this.aggregate(roles.value, aggMode);
            const prevAgg = roles.previousValue ? this.aggregate(roles.previousValue, aggMode) : null;
            const deltaAgg = roles.deltaPct ? this.aggregate(roles.deltaPct, aggMode) : null;

            const formatStr = roles.value.source.format || "";
            const valueLabel = this.resolveLabel(roles.value.source.displayName);
            const formattedValue = this.formatValue(valueAgg, formatStr);
            const deltaPct = this.computeDeltaPct(deltaAgg, valueAgg, prevAgg, roles.deltaPct?.source.format);
            const trendData = this.extractTrend(roles.trendValue);

            const card = this.buildCard({
                label: valueLabel,
                value: formattedValue,
                deltaPct,
                trend: trendData,
                viewport: options.viewport,
            });

            this.target.appendChild(card);
        } catch (e) {
            this.renderEmpty("Error: " + String(e));
        }
    }

    public getFormattingModel(): powerbi.visuals.FormattingModel {
        return this.formattingSettingsService.buildFormattingModel(this.settings);
    }

    // ---------------------------------------------------------------- helpers

    private scanRoles(dv: DataView): RoleScan {
        const out: RoleScan = {};
        const values = dv.categorical?.values;
        if (!values) return out;
        for (const col of values) {
            const r = col.source.roles || {};
            if (r["value"] && !out.value) out.value = col;
            if (r["previousValue"] && !out.previousValue) out.previousValue = col;
            if (r["deltaPct"] && !out.deltaPct) out.deltaPct = col;
            if (r["trendValue"] && !out.trendValue) out.trendValue = col;
        }
        return out;
    }

    private aggregate(col: DataViewValueColumn, mode: string): number | null {
        if (!col) return null;
        if (mode === "auto") {
            // 1) Trust PBI's pre-computed grand total when present.
            const sub: powerbi.PrimitiveValue | undefined =
                (col as { subtotal?: powerbi.PrimitiveValue }).subtotal;
            if (sub != null) {
                const n = Number(sub);
                if (Number.isFinite(n)) return n;
            }
            // 2) Sniff the measure to pick a sane fallback.
            return this.reduceCol(col, this.sniffAuto(col));
        }
        return this.reduceCol(col, mode);
    }

    private sniffAuto(col: DataViewValueColumn): "sum" | "avg" {
        const fmt = (col.source?.format || "").toLowerCase();
        const name = (col.source?.displayName || "").toLowerCase();
        // Percent-formatted or named like a ratio → average. Captures things
        // like "Margin %", "AOV", "Avg Order Value", "Sales per Rep", "Conv Rate".
        if (fmt.indexOf("%") >= 0) return "avg";
        if (/\bavg\b|\baverage\b|\bper\b|\brate\b|\bratio\b|\bmargin\b|\bao[vV]\b/.test(name)) {
            return "avg";
        }
        return "sum";
    }

    private reduceCol(col: DataViewValueColumn, mode: string): number | null {
        if (!col.values || col.values.length === 0) return null;
        const nums: number[] = [];
        for (const v of col.values) {
            if (v == null) continue;
            const n = Number(v);
            if (!Number.isNaN(n)) nums.push(n);
        }
        if (nums.length === 0) return null;
        switch (mode) {
            case "sum":   return nums.reduce((a, b) => a + b, 0);
            case "avg":   return nums.reduce((a, b) => a + b, 0) / nums.length;
            case "last":  return nums[nums.length - 1];
            case "first": return nums[0];
            case "min":   return Math.min(...nums);
            case "max":   return Math.max(...nums);
            default:      return nums.reduce((a, b) => a + b, 0);
        }
    }

    private extractTrend(col?: DataViewValueColumn): number[] {
        if (!col || !col.values) return [];
        const out: number[] = [];
        for (const v of col.values) {
            if (v == null) continue;
            const n = Number(v);
            if (!Number.isNaN(n)) out.push(n);
        }
        return out;
    }

    private resolveLabel(fallback: string): string {
        const override = (this.settings.cardSettings.label.value || "").trim();
        return override || fallback || "Metric";
    }

    private computeDeltaPct(
        deltaAgg: number | null,
        valueAgg: number | null,
        prevAgg: number | null,
        deltaFmt: string | undefined,
    ): number | null {
        if (deltaAgg != null) {
            // If formatted as percent (e.g. "0.0%"), value comes through as fraction (0.124 = 12.4%)
            const isPctFmt = !!(deltaFmt && deltaFmt.indexOf("%") >= 0);
            return isPctFmt ? deltaAgg * 100 : deltaAgg;
        }
        if (valueAgg != null && prevAgg != null && prevAgg !== 0) {
            return ((valueAgg - prevAgg) / Math.abs(prevAgg)) * 100;
        }
        return null;
    }

    private formatValue(value: number | null, format: string): string {
        if (value == null) return "—";
        const isPct = format.indexOf("%") >= 0;
        const isCurrency = /[$€£¥]|USD|EUR|GBP/.test(format);
        if (isPct) {
            // Power BI sends fractions for percent-formatted measures
            return (value * 100).toFixed(1) + "%";
        }
        if (isCurrency) return this.fmtCompactCurrency(value);
        // Default — large numbers compact, small numbers commas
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

    // ---------------------------------------------------------------- render

    private renderEmpty(msg: string): void {
        const el = document.createElement("div");
        el.className = "kpi-empty";
        el.textContent = msg;
        this.target.appendChild(el);
    }

    private buildCard(args: {
        label: string;
        value: string;
        deltaPct: number | null;
        trend: number[];
        viewport: powerbi.IViewport;
    }): HTMLElement {
        const s = this.settings.cardSettings;
        const accent = s.accent.value.value || "#6366F1";
        const iconName = (s.icon.value.value as IconName) || "trending";
        const invert = !!s.invertDelta.value;
        const showSpark = !!s.showSparkline.value;
        const smooth = !!s.smoothLine.value;

        // Scale typography slightly when the card is squeezed.
        const w = args.viewport.width;
        const h = args.viewport.height;
        const sf = Math.max(0.78, Math.min(1.4, Math.min(w / 220, h / 130)));

        const card = document.createElement("div");
        card.className = "kpi-card";
        card.style.setProperty("--accent", accent);
        card.style.setProperty("--accent-soft", this.softFromAccent(accent));

        // Head: label + icon badge
        const head = document.createElement("div");
        head.className = "kpi-head";
        const labelEl = document.createElement("span");
        labelEl.className = "kpi-label";
        labelEl.textContent = args.label;
        labelEl.style.fontSize = (11 * sf).toFixed(1) + "px";
        head.appendChild(labelEl);

        const badge = document.createElement("div");
        badge.className = "kpi-badge accent";
        badge.appendChild(renderIcon(iconName, Math.round(12 * sf), 1.8));
        head.appendChild(badge);
        card.appendChild(head);

        // Value
        const valueEl = document.createElement("div");
        valueEl.className = "kpi-value";
        valueEl.textContent = args.value;
        valueEl.style.fontSize = (28 * sf).toFixed(1) + "px";
        valueEl.style.fontWeight = "700";
        valueEl.style.letterSpacing = "-0.03em";
        card.appendChild(valueEl);

        // Delta row
        const row = document.createElement("div");
        row.className = "kpi-row";

        if (args.deltaPct != null && Number.isFinite(args.deltaPct)) {
            const positiveSign = args.deltaPct >= 0;
            const positiveSentiment = invert ? !positiveSign : positiveSign;
            const delta = document.createElement("span");
            delta.className = "kpi-delta " + (positiveSentiment ? "pos" : "neg");
            delta.appendChild(renderIcon(positiveSign ? "arrow-up" : "arrow-down", Math.round(9 * sf), 2.6));
            const deltaText = document.createElement("span");
            deltaText.textContent = Math.abs(args.deltaPct).toFixed(1) + "%";
            delta.appendChild(deltaText);
            row.appendChild(delta);
        }

        const vs = document.createElement("span");
        vs.className = "kpi-vs";
        vs.textContent = "vs. last period";
        vs.style.fontSize = (10.5 * sf).toFixed(1) + "px";
        row.appendChild(vs);
        card.appendChild(row);

        // Sparkline
        if (showSpark && args.trend.length >= 2) {
            const spark = document.createElement("div");
            spark.className = "kpi-spark";
            spark.appendChild(renderSparkline(args.trend, {
                width: 140,
                height: 32,
                stroke: accent,
                gradientId: "spark-grad-" + (++GRAD_COUNTER),
                smooth,
            }));
            card.appendChild(spark);
        } else if (showSpark) {
            // Reserve space so the layout doesn't pop when no trend data is bound.
            const spacer = document.createElement("div");
            spacer.className = "kpi-spark";
            card.appendChild(spacer);
        }

        return card;
    }

    private softFromAccent(hex: string): string {
        // Build a 12%-mix-on-white version of the accent for the badge background.
        const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
        if (!m) return "#EEF0FE";
        const n = parseInt(m[1], 16);
        const r = (n >> 16) & 0xff;
        const g = (n >> 8) & 0xff;
        const b = n & 0xff;
        const mix = (c: number) => Math.round(c * 0.12 + 255 * 0.88);
        const toHex = (c: number) => c.toString(16).padStart(2, "0");
        return "#" + toHex(mix(r)) + toHex(mix(g)) + toHex(mix(b));
    }
}
