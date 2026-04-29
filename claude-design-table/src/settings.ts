"use strict";

import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsModel = formattingSettings.Model;
import FormattingSettingsSlice = formattingSettings.Slice;

class CardSettings extends FormattingSettingsCard {
    title = new formattingSettings.TextInput({
        name: "title",
        displayName: "Title",
        value: "Regional Performance",
        placeholder: "Regional Performance",
    });

    subtitle = new formattingSettings.TextInput({
        name: "subtitle",
        displayName: "Subtitle override",
        value: "",
        placeholder: "Auto-built from measure names",
    });

    showSubtitle = new formattingSettings.ToggleSwitch({
        name: "showSubtitle",
        displayName: "Show subtitle",
        value: true,
    });

    rowCap = new formattingSettings.NumUpDown({
        name: "rowCap",
        displayName: "Max rows",
        value: 12,
    });

    name: string = "card";
    displayName: string = "Card";
    slices: Array<FormattingSettingsSlice> = [
        this.title,
        this.subtitle,
        this.showSubtitle,
        this.rowCap,
    ];
}

class BarsSettings extends FormattingSettingsCard {
    color1 = new formattingSettings.ColorPicker({
        name: "color1",
        displayName: "Bar 1 colour",
        value: { value: "#6366F1" },
    });
    color2 = new formattingSettings.ColorPicker({
        name: "color2",
        displayName: "Bar 2 colour",
        value: { value: "#14B8A6" },
    });
    color3 = new formattingSettings.ColorPicker({
        name: "color3",
        displayName: "Bar 3 colour",
        value: { value: "#F59E0B" },
    });
    color4 = new formattingSettings.ColorPicker({
        name: "color4",
        displayName: "Bar 4 colour",
        value: { value: "#EC4899" },
    });

    name: string = "bars";
    displayName: string = "Bars";
    slices: Array<FormattingSettingsSlice> = [
        this.color1, this.color2, this.color3, this.color4,
    ];
}

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    cardSettings = new CardSettings();
    barsSettings = new BarsSettings();
    cards = [this.cardSettings, this.barsSettings];
}
