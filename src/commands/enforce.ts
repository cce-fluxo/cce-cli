import { Command } from "commander";
import { runCoverage } from "../core/coverage";
import { checkNewFilesHaveTests } from "../core/fileCheck";

export const enforceCommand = new Command("enforce")
  .description("Executa regras obrigatórias para CI")
  .action(async () => {
    try {
      await runCoverage();
      await checkNewFilesHaveTests();
      console.log("✅ CI Enforcement passou.");
    } catch (err) {
      console.error("❌ CI bloqueado:", err instanceof Error ? err.message : err);
      process.exit(1);
    }
  });