"use strict";

import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsModel = formattingSettings.Model;
import FormattingSettingsSlice = formattingSettings.Slice;

class CardSettings extends FormattingSettingsCard {
    label = new formattingSettings.TextInput({
        name: "label",
        displayName: "Label override",
        value: "",
        placeholder: "Falls back to Value's display name",
    });

    icon = new formattingSettings.ItemDropdown({
        name: "icon",
        displayName: "Icon",
        items: [
            { displayName: "Trending up", value: "trending" },
            { displayName: "Layers (cost)", value: "layers" },
            { displayName: "Sparkle (profit)", value: "sparkle" },
            { displayName: "Gauge (margin)", value: "gauge" },
            { displayName: "Cart (orders)", value: "cart" },
            { displayName: "Receipt (AOV)", value: "receipt" },
        ],
        value: { displayName: "Trending up", value: "trending" },
    });

    accent = new formattingSettings.ColorPicker({
        name: "accent",
        displayName: "Accent colour",
        value: { value: "#6366F1" },
    });

    invertDelta = new formattingSettings.ToggleSwitch({
        name: "invertDelta",
        displayName: "Invert delta colours",
        value: false,
    });

    showSparkline = new formattingSettings.ToggleSwitch({
        name: "showSparkline",
        displayName: "Show sparkline",
        value: true,
    });

    smoothLine = new formattingSettings.ToggleSwitch({
        name: "smoothLine",
        displayName: "Smooth line",
        value: true,
    });

    aggregation = new formattingSettings.ItemDropdown({
        name: "aggregation",
        displayName: "Headline aggregation",
        items: [
            { displayName: "Auto (subtotal, then sum)", value: "auto" },
            { displayName: "Sum", value: "sum" },
            { displayName: "Average", value: "avg" },
            { displayName: "Last", value: "last" },
            { displayName: "First", value: "first" },
            { displayName: "Min", value: "min" },
            { displayName: "Max", value: "max" },
        ],
        value: { displayName: "Auto (subtotal, then sum)", value: "auto" },
    });

    name: string = "card";
    displayName: string = "Card";
    slices: Array<FormattingSettingsSlice> = [
        this.label,
        this.icon,
        this.accent,
        this.invertDelta,
        this.showSparkline,
        this.smoothLine,
        this.aggregation,
    ];
}

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    cardSettings = new CardSettings();
    cards = [this.cardSettings];
}
