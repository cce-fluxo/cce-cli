import { Command } from "commander";
import chalk from "chalk";
import { askCceKnowledge } from "../ai/askRag.js";

export const aiAskCommand = new Command("ai:ask")
  .description("Consulta a base de conhecimento RAG da CCE com inteligência artificial")
  .argument("<pergunta>", "A pergunta sobre padronização, código, arquitetura ou diretrizes da CCE")
  .action(async (pergunta: string) => {
    if (!pergunta || pergunta.trim().length === 0) {
      console.log(chalk.yellow("Por favor, forneça uma pergunta. Exemplo: cce ai:ask \"Como funciona a autenticação no backend?\""));
      return;
    }

    console.log(chalk.bold.cyan("╔════════════════════════════════════════════════════════════════╗"));
    console.log(chalk.bold.cyan("║                  🤖 RAG CCE KNOWLEDGE BASE                     ║"));
    console.log(chalk.bold.cyan("╚════════════════════════════════════════════════════════════════╝\n"));
    console.log(chalk.gray(`❓ Pergunta: "${pergunta}"`));
    console.log(chalk.blue("🔎 Consultando base de conhecimento vetorial e gerando resposta...\n"));

    try {
      const result = await askCceKnowledge(pergunta);

      if (result.sources.length > 0) {
        console.log(chalk.bold.yellow("📚 DIRETRIZES CONSULTADAS NO BANCO VETORIAL:"));
        result.sources.forEach((src, i) => {
          console.log(chalk.gray(`  [${i + 1}] ${src.title} (Relevância: ${(src.similarity * 100).toFixed(1)}%)`));
        });
        console.log();
      }

      console.log(chalk.bold.green("✨ RESPOSTA:"));
      console.log(chalk.gray("─".repeat(64)));
      console.log(chalk.white(result.answer));
      console.log(chalk.gray("─".repeat(64)));
      console.log();
    } catch (error) {
      console.error(chalk.bold.red("❌ Erro ao consultar RAG CCE:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
