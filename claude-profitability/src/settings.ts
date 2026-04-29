"use strict";

import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsModel = formattingSettings.Model;
import FormattingSettingsSlice = formattingSettings.Slice;

class CardSettings extends FormattingSettingsCard {
    title = new formattingSettings.TextInput({
        name: "title",
        displayName: "Title",
        value: "Profitability Matrix",
        placeholder: "Profitability Matrix",
    });

    subtitle = new formattingSettings.TextInput({
        name: "subtitle",
        displayName: "Subtitle",
        value: "Gross margin by region × category",
        placeholder: "Gross margin by region × category",
    });

    showSubtitle = new formattingSettings.ToggleSwitch({
        name: "showSubtitle",
        displayName: "Show subtitle",
        value: true,
    });

    showAvg = new formattingSettings.ToggleSwitch({
        name: "showAvg",
        displayName: "Show average column",
        value: true,
    });

    name: string = "card";
    displayName: string = "Card";
    slices: Array<FormattingSettingsSlice> = [
        this.title,
        this.subtitle,
        this.showSubtitle,
        this.showAvg,
    ];
}

class HeatSettings extends FormattingSettingsCard {
    color = new formattingSettings.ColorPicker({
        name: "color",
        displayName: "High-end colour",
        value: { value: "#14B8A6" },
    });

    name: string = "heat";
    displayName: string = "Heat scale";
    slices: Array<FormattingSettingsSlice> = [this.color];
}

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    cardSettings = new CardSettings();
    heatSettings = new HeatSettings();
    cards = [this.cardSettings, this.heatSettings];
}
