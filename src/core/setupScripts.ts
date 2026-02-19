import fs from "fs";
import { type Preset, getDefaultPreset } from "./presets.js";

export function updatePackageJsonScripts(preset?: Preset): void {
    const p = preset ?? getDefaultPreset();

    console.log("⚙️  Atualizando package.json...");

    if (!fs.existsSync("package.json")) {
        console.log("⚠️  package.json não encontrado, pulando...");
        return;
    }

    const packageJson = JSON.parse(fs.readFileSync("package.json", "utf-8"));
    packageJson.scripts = packageJson.scripts || {};
    packageJson.scripts.test = "jest";
    packageJson.scripts.lint = "eslint . --cache";
    packageJson.scripts["lint:fix"] = "eslint . --cache --fix";

    // Usa o build command do preset se não existir
    if (!packageJson.scripts.build) {
        packageJson.scripts.build = p.buildCommand;
    }

    fs.writeFileSync("package.json", JSON.stringify(packageJson, null, 2));
}
