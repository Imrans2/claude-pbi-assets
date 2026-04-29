"use strict";

import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";

import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsModel = formattingSettings.Model;
import FormattingSettingsSlice = formattingSettings.Slice;

class CardSettings extends FormattingSettingsCard {
    title = new formattingSettings.TextInput({
        name: "title",
        displayName: "Title",
        value: "Top Salespeople",
        placeholder: "Top Salespeople",
    });

    subtitle = new formattingSettings.TextInput({
        name: "subtitle",
        displayName: "Subtitle",
        value: "By gross sales · vs. quarterly target",
        placeholder: "By gross sales · vs. quarterly target",
    });

    showSubtitle = new formattingSettings.ToggleSwitch({
        name: "showSubtitle",
        displayName: "Show subtitle",
        value: true,
    });

    name: string = "card";
    displayName: string = "Card";
    slices: Array<FormattingSettingsSlice> = [
        this.title,
        this.subtitle,
        this.showSubtitle,
    ];
}

export class VisualFormattingSettingsModel extends FormattingSettingsModel {
    cardSettings = new CardSettings();
    cards = [this.cardSettings];
}
