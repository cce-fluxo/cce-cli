import { Command } from "commander";
import { execSync } from "child_process";
import chalk from "chalk";
import { reviewCode } from "../ai/reviewCode.js";
import { displayReviewInTerminal, saveReviewAsMarkdown } from "../utils/reportUtils.js";

export const aiReviewCommand = new Command("ai:review")
  .description("Executa code review automático com Gemini")
  .option("--terminal", "Exibe resultado no terminal em vez de arquivo")
  .action(async (options) => {
    const diff = execSync("git diff").toString();

    if (!diff) {
      console.log(chalk.yellow("Nenhuma alteração encontrada."));
      return;
    }

    try {
      const analysis = await reviewCode(diff, (msg) => {
        console.log(chalk.cyan(msg));
      });

      if (options.terminal) {
        displayReviewInTerminal(analysis);
      } else {
        saveReviewAsMarkdown(analysis, "Diff Analisado", diff);
      }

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
