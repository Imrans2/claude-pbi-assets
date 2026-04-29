// Inline SVG icon library — mirrors the icon set from the design's icons.jsx.
// Returns an SVG element you can append into the icon badge slot.

const SVG_NS = "http://www.w3.org/2000/svg";

export type IconName =
    | "trending"
    | "layers"
    | "sparkle"
    | "gauge"
    | "cart"
    | "receipt"
    | "arrow-up"
    | "arrow-down";

const PATHS: Record<IconName, string[]> = {
    "trending":   ["M3 17l6-6 4 4 7-7", "M14 8h6v6"],
    "layers":     ["M12 3 3 8l9 5 9-5-9-5z", "M3 13l9 5 9-5M3 18l9 5 9-5"],
    "sparkle":    ["M12 4l1.6 4.4L18 10l-4.4 1.6L12 16l-1.6-4.4L6 10l4.4-1.6L12 4z", "M19 16l.7 1.8L21.5 19l-1.8.7L19 21l-.7-1.8L16.5 19l1.8-.7L19 16z"],
    "gauge":      ["M3 16a9 9 0 1 1 18 0", "M12 16l4-4"],
    "cart":       ["M3 4h2l2.5 12a2 2 0 0 0 2 1.6h7.5a2 2 0 0 0 2-1.5L21 8H6.5", "M9 20m-1.2 0a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0 -2.4 0", "M17 20m-1.2 0a1.2 1.2 0 1 0 2.4 0 1.2 1.2 0 1 0 -2.4 0"],
    "receipt":    ["M5 3h14v18l-3-2-3 2-3-2-3 2-2-2V3z", "M8 8h8M8 12h8M8 16h5"],
    "arrow-up":   ["M12 19V5M5 12l7-7 7 7"],
    "arrow-down": ["M12 5v14M5 12l7 7 7-7"],
};

export function renderIcon(name: IconName, size = 14, strokeWidth = 1.8): SVGSVGElement {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", String(strokeWidth));
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    for (const d of PATHS[name]) {
        const p = document.createElementNS(SVG_NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
    }
    return svg;
}
