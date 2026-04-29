import tseslint from "@typescript-eslint/eslint-plugin";
import powerbiVisuals from "eslint-plugin-powerbi-visuals";

export default [
    {
        files: ["src/**/*.ts"],
        plugins: {
            "@typescript-eslint": tseslint,
            "powerbi-visuals": powerbiVisuals
        },
        rules: {}
    }
];
