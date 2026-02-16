import { Command } from "commander";
import { execSync } from "child_process";
import chalk from "chalk";
import fs from "fs";
import path from "path";
import { reviewCode, ReviewResult } from "../ai/reviewCode.js";

// Constantes centralizadas
const SEVERITY_COLORS = {
  low: chalk.green,
  medium: chalk.yellow,
  high: chalk.red
} as const;

const SEVERITY_EMOJI = {
  low: "🟢",
  medium: "🟡",
  high: "🔴"
} as const;

/**
 * Gera um relatório em formato Markdown a partir da análise de código.
 * @param analysis - Resultado da análise de código pela IA
 * @param diff - Diff do Git analisado
 * @returns String contendo o relatório formatado em Markdown
 */
function generateMarkdownReport(analysis: ReviewResult, diff: string): string {
  const timestamp = new Date().toLocaleString("pt-BR");
  
  let markdown = `# 📝 Code Review IA\n\n`;
  markdown += `**Data:** ${timestamp}\n`;
  markdown += `**Severidade:** ${SEVERITY_EMOJI[analysis.severity]} ${analysis.severity.toUpperCase()}\n\n`;
  markdown += `---\n\n`;
  
  markdown += `## 📊 Resumo\n\n${analysis.summary}\n\n`;
  
  if (analysis.issues.length > 0) {
    markdown += `## ⚠️ Problemas Encontrados\n\n`;
    analysis.issues.forEach((issue: string, i: number) => {
      markdown += `${i + 1}. ${issue}\n`;
    });
    markdown += `\n`;
  }
  
  if (analysis.suggestions.length > 0) {
    markdown += `## 💡 Sugestões de Melhoria\n\n`;
    analysis.suggestions.forEach((suggestion: string, i: number) => {
      markdown += `${i + 1}. ${suggestion}\n`;
    });
    markdown += `\n`;
  }
  
  markdown += `## 🔍 Diff Analisado\n\n\`\`\`diff\n${diff}\n\`\`\`\n`;
  
  return markdown;
}

/**
 * Exibe o resultado da revisão de código no terminal com formatação colorida.
 * @param analysis - Resultado da análise de código pela IA
 */
function displayReviewInTerminal(analysis: ReviewResult): void {
  console.log(chalk.bold.cyan("╔════════════════════════════════════════════════════════════════╗"));
  console.log(chalk.bold.cyan("║                    📝 CODE REVIEW IA                           ║"));
  console.log(chalk.bold.cyan("╚════════════════════════════════════════════════════════════════╝\n"));
  console.log(SEVERITY_COLORS[analysis.severity](`${SEVERITY_EMOJI[analysis.severity]} Severidade: ${analysis.severity.toUpperCase()}\n`));
  
  console.log(chalk.bold.blue("📊 RESUMO"));
  console.log(chalk.gray("─".repeat(60)));
  console.log(chalk.white(analysis.summary));
  console.log();

  if (analysis.issues.length > 0) {
    console.log(chalk.bold.yellow("⚠️  PROBLEMAS ENCONTRADOS"));
    console.log(chalk.gray("─".repeat(60)));
    analysis.issues.forEach((issue: string, i: number) => {
      console.log(chalk.yellow(`  ${i + 1}. ${issue}`));
    });
    console.log();
  }

  if (analysis.suggestions.length > 0) {
    console.log(chalk.bold.green("💡 SUGESTÕES DE MELHORIA"));
    console.log(chalk.gray("─".repeat(60)));
    analysis.suggestions.forEach((suggestion: string, i: number) => {
      console.log(chalk.green(`  ${i + 1}. ${suggestion}`));
    });
    console.log();
  }
}

/**
 * Salva o resultado da revisão de código em um arquivo Markdown e tenta abri-lo no VS Code.
 * @param analysis - Resultado da análise de código pela IA
 * @param diff - Diff do Git analisado
 * @returns Caminho do arquivo salvo
 */
function saveReviewAsMarkdown(analysis: ReviewResult, diff: string): string {
  const reviewDir = path.join(process.cwd(), ".cce", "reviews");
  if (!fs.existsSync(reviewDir)) {
    fs.mkdirSync(reviewDir, { recursive: true });
  }

  const filename = `review-${Date.now()}.md`;
  const filepath = path.join(reviewDir, filename);
  const markdown = generateMarkdownReport(analysis, diff);
  
  fs.writeFileSync(filepath, markdown);

  console.log(chalk.green(`✅ Review salvo em: ${chalk.bold(filepath)}\n`));
  
  // Tenta abrir no VS Code
  try {
    execSync(`code "${filepath}"`, { stdio: "ignore" });
    console.log(chalk.blue("📂 Arquivo aberto no VS Code\n"));
  } catch {
    console.log(chalk.yellow("💡 Abra o arquivo manualmente para visualizar\n"));
  }

  // Mostra resumo no terminal
  console.log(`${SEVERITY_EMOJI[analysis.severity]} Severidade: ${chalk.bold(analysis.severity.toUpperCase())}`);
  console.log(`⚠️  ${analysis.issues.length} problema(s) encontrado(s)`);
  console.log(`💡 ${analysis.suggestions.length} sugestão(ões) de melhoria\n`);

  return filepath;
}

export const aiReviewCommand = new Command("ai:review")
  .description("Executa code review automático com Gemini")
  .option("--terminal", "Exibe resultado no terminal em vez de arquivo")
  .action(async (options) => {
    const diff = execSync("git diff").toString();

    if (!diff) {
      console.log(chalk.yellow("Nenhuma alteração encontrada."));
      return;
    }

    console.log(chalk.blue("🔍 Analisando código...\n"));

    try {
      const analysis = await reviewCode(diff);

      if (options.terminal) {
        displayReviewInTerminal(analysis);
      } else {
        saveReviewAsMarkdown(analysis, diff);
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
