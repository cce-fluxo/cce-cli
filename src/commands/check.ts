import { Command } from "commander";
import { runLint } from "../core/lint.js";
import { runBuild } from "../core/build.js";
import { runTests } from "../core/test.js";
import { runCoverage } from "../core/coverage.js";

export const checkCommand = new Command("check")
  .description("Roda Quality Gate da CCE")
  .action(async () => {
    try {
      await runLint();
      await runBuild();
      await runTests();
      await runCoverage();
      console.log("✅ Projeto aprovado para push!");
    } catch (err) {
      console.log("❌ Falha no Quality Gate");
      process.exit(1);
    }
  });