import { Command } from "commander";
import { detectPackageManager } from "../core/packageManager.js";
import { installJestDeps, createJestConfig } from "../core/setupJest.js";
import { installEslintDeps, createEslintConfig } from "../core/setupEslint.js";
import { updatePackageJsonScripts } from "../core/setupScripts.js";
import { createCIWorkflow } from "../core/setupCI.js";
import { getPreset, getDefaultPreset, PRESETS, type Preset } from "../core/presets.js";

export const initCommand = new Command("init")
  .description("Inicializa padrão da CCE CLI no projeto")
  .option("--preset <tipo>", `Framework: ${Object.keys(PRESETS).join(", ")}`)
  .action((options) => {
    const preset: Preset = options.preset
      ? getPreset(options.preset)
      : getDefaultPreset();

    console.log(`🚀 Inicializando o projeto com o padrão da CCE CLI (${preset.name})...\n`);

    const pm = detectPackageManager();

    installJestDeps(pm, preset);
    createJestConfig(preset);

    installEslintDeps(pm);
    createEslintConfig();

    updatePackageJsonScripts(preset);
    createCIWorkflow(preset);

    console.log("\n✅ Projeto inicializado com sucesso!");
    console.log("\n📋 Próximos passos:");
    console.log("  1. Execute 'cce check' antes de fazer push");
    console.log("  2. Configure o secret GH_PACKAGES_TOKEN no GitHub do projeto para o CI funcionar");
  });