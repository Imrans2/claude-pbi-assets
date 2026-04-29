// Sparkline renderer — gradient-filled area + crisp stroke line.
// Mirrors the Sparkline component in charts.jsx from the design.

const SVG_NS = "http://www.w3.org/2000/svg";

export interface SparklineOptions {
    width: number;
    height: number;
    stroke: string;
    gradientId: string;
    smooth: boolean;
}

const DOWNSAMPLE_TARGET = 40;
const MOVING_AVG_WINDOW = 7;
const SMOOTH_PASSES = 2;

function downsample(values: number[], target: number): number[] {
    if (values.length <= target) return values;
    const out: number[] = [];
    const bucket = values.length / target;
    for (let i = 0; i < target; i++) {
        const start = Math.floor(i * bucket);
        const end = Math.max(start + 1, Math.floor((i + 1) * bucket));
        let sum = 0;
        let n = 0;
        for (let j = start; j < end && j < values.length; j++) {
            sum += values[j];
            n++;
        }
        out.push(n > 0 ? sum / n : values[start]);
    }
    return out;
}

function movingAverage(values: number[], window: number): number[] {
    if (values.length < window || window < 2) return values;
    const half = Math.floor(window / 2);
    const out: number[] = [];
    for (let i = 0; i < values.length; i++) {
        let sum = 0;
        let n = 0;
        const lo = Math.max(0, i - half);
        const hi = Math.min(values.length - 1, i + half);
        for (let j = lo; j <= hi; j++) {
            sum += values[j];
            n++;
        }
        out.push(sum / n);
    }
    return out;
}

function buildSmoothPath(pts: Array<[number, number]>): string {
    if (pts.length === 0) return "";
    if (pts.length === 1) return `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    if (pts.length === 2) {
        return `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)} L${pts[1][0].toFixed(2)} ${pts[1][1].toFixed(2)}`;
    }
    // Catmull-Rom -> cubic Bezier with tension 0.5.
    const tension = 0.5;
    let d = `M${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
    for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const cp1x = p1[0] + (p2[0] - p0[0]) / 6 * tension;
        const cp1y = p1[1] + (p2[1] - p0[1]) / 6 * tension;
        const cp2x = p2[0] - (p3[0] - p1[0]) / 6 * tension;
        const cp2y = p2[1] - (p3[1] - p1[1]) / 6 * tension;
        d += ` C${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
    }
    return d;
}

function buildLinearPath(pts: Array<[number, number]>): string {
    return pts
        .map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(2)} ${p[1].toFixed(2)}`)
        .join(" ");
}

export function renderSparkline(values: number[], opts: SparklineOptions): SVGSVGElement {
    const { width, height, stroke, gradientId, smooth } = opts;
    const pad = 3;

    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("width", "100%");
    svg.setAttribute("height", "100%");

    if (values.length < 2) return svg;

    let series: number[];
    if (smooth) {
        series = downsample(values, DOWNSAMPLE_TARGET);
        for (let p = 0; p < SMOOTH_PASSES; p++) {
            series = movingAverage(series, MOVING_AVG_WINDOW);
        }
    } else {
        series = values;
    }
    const min = Math.min(...series);
    const max = Math.max(...series);
    const range = max - min || 1;

    const pts: Array<[number, number]> = series.map((v, i) => {
        const x = pad + (i / (series.length - 1)) * (width - pad * 2);
        const y = pad + (1 - (v - min) / range) * (height - pad * 2);
        return [x, y];
    });

    const line = smooth ? buildSmoothPath(pts) : buildLinearPath(pts);
    const last = pts[pts.length - 1];
    const area = `${line} L ${last[0].toFixed(2)} ${height - pad} L ${pad} ${height - pad} Z`;

    const defs = document.createElementNS(SVG_NS, "defs");
    const grad = document.createElementNS(SVG_NS, "linearGradient");
    grad.setAttribute("id", gradientId);
    grad.setAttribute("x1", "0");
    grad.setAttribute("x2", "0");
    grad.setAttribute("y1", "0");
    grad.setAttribute("y2", "1");
    const stopA = document.createElementNS(SVG_NS, "stop");
    stopA.setAttribute("offset", "0%");
    stopA.setAttribute("stop-color", stroke);
    stopA.setAttribute("stop-opacity", "0.18");
    const stopB = document.createElementNS(SVG_NS, "stop");
    stopB.setAttribute("offset", "100%");
    stopB.setAttribute("stop-color", stroke);
    stopB.setAttribute("stop-opacity", "0");
    grad.appendChild(stopA);
    grad.appendChild(stopB);
    defs.appendChild(grad);
    svg.appendChild(defs);

    const areaPath = document.createElementNS(SVG_NS, "path");
    areaPath.setAttribute("d", area);
    areaPath.setAttribute("fill", `url(#${gradientId})`);
    svg.appendChild(areaPath);

    const linePath = document.createElementNS(SVG_NS, "path");
    linePath.setAttribute("d", line);
    linePath.setAttribute("fill", "none");
    linePath.setAttribute("stroke", stroke);
    linePath.setAttribute("stroke-width", "1.6");
    linePath.setAttribute("stroke-linecap", "round");
    linePath.setAttribute("stroke-linejoin", "round");
    svg.appendChild(linePath);

    return svg;
}
