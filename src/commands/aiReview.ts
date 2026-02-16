import { Command } from "commander";
import { execSync } from "child_process";
import chalk from "chalk";
import { reviewCode } from "../ai/reviewCode.js";

export const aiReviewCommand = new Command("ai:review")
  .description("Executa code review automático com Gemini")
  .action(async () => {
    const diff = execSync("git diff").toString();

    if (!diff) {
      console.log(chalk.yellow("Nenhuma alteração encontrada."));
      return;
    }

    console.log(chalk.blue("🔍 Analisando código...\n"));

    try {
      const analysis = await reviewCode(diff);

      // Header
      console.log(chalk.bold.cyan("╔════════════════════════════════════════════════════════════════╗"));
      console.log(chalk.bold.cyan("║                    📝 CODE REVIEW IA                           ║"));
      console.log(chalk.bold.cyan("╚════════════════════════════════════════════════════════════════╝\n"));

      // Severity badge
      const severityColors = {
        low: chalk.green,
        medium: chalk.yellow,
        high: chalk.red
      };
      const severityEmoji = {
        low: "🟢",
        medium: "🟡",
        high: "🔴"
      };
      console.log(severityColors[analysis.severity](`${severityEmoji[analysis.severity]} Severidade: ${analysis.severity.toUpperCase()}\n`));

      // Summary
      console.log(chalk.bold.blue("📊 RESUMO"));
      console.log(chalk.gray("─".repeat(60)));
      console.log(chalk.white(analysis.summary));
      console.log();

      // Issues
      if (analysis.issues.length > 0) {
        console.log(chalk.bold.yellow("⚠️  PROBLEMAS ENCONTRADOS"));
        console.log(chalk.gray("─".repeat(60)));
        analysis.issues.forEach((issue, i) => {
          console.log(chalk.yellow(`  ${i + 1}. ${issue}`));
        });
        console.log();
      }

      // Suggestions
      if (analysis.suggestions.length > 0) {
        console.log(chalk.bold.green("💡 SUGESTÕES DE MELHORIA"));
        console.log(chalk.gray("─".repeat(60)));
        analysis.suggestions.forEach((suggestion, i) => {
          console.log(chalk.green(`  ${i + 1}. ${suggestion}`));
        });
        console.log();
      }

      // Footer
      if (analysis.severity === "high") {
        console.log(chalk.bold.red("❌ Recomenda-se revisar o código antes do commit.\n"));
        process.exit(1);
      } else {
        console.log(chalk.bold.green("✅ Review concluído.\n"));
      }
    } catch (error) {
      console.error(chalk.bold.red("❌ Erro ao executar review:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });