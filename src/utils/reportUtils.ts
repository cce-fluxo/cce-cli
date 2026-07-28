import chalk from "chalk";
import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { ReviewResult } from "../ai/reviewCode.js";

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
 * @param sourceLabel - Rótulo da fonte (ex: "Diff Analisado" ou "Arquivo Analisado")
 * @param sourceCode - Código fonte ou diff
 * @returns String contendo o relatório formatado em Markdown
 */
export function generateMarkdownReport(analysis: ReviewResult, sourceLabel: string, sourceCode: string): string {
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
  
  markdown += `## 🔍 ${sourceLabel}\n\n\`\`\`diff\n${sourceCode}\n\`\`\`\n`;
  
  return markdown;
}

/**
 * Exibe o resultado da revisão de código no terminal com formatação colorida.
 * @param analysis - Resultado da análise de código pela IA
 */
export function displayReviewInTerminal(analysis: ReviewResult): void {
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
 * @param sourceLabel - Rótulo da fonte (ex: "Diff Analisado")
 * @param sourceCode - Código fonte analisado
 * @returns Caminho do arquivo salvo
 */
export function saveReviewAsMarkdown(analysis: ReviewResult, sourceLabel: string, sourceCode: string): string {
  const reviewDir = path.join(process.cwd(), ".cce", "reviews");
  if (!fs.existsSync(reviewDir)) {
    fs.mkdirSync(reviewDir, { recursive: true });
  }

  const filename = `review-${Date.now()}.md`;
  const filepath = path.join(reviewDir, filename);
  const markdown = generateMarkdownReport(analysis, sourceLabel, sourceCode);
  
  fs.writeFileSync(filepath, markdown);

  console.log(chalk.green(`✅ Review salvo em: ${chalk.bold(filepath)}\n`));
  
  try {
    execSync(`code "${filepath}"`, { stdio: "ignore" });
    console.log(chalk.blue("📂 Arquivo aberto no VS Code\n"));
  } catch {
    console.log(chalk.yellow("💡 Abra o arquivo manualmente para visualizar\n"));
  }

  console.log(`${SEVERITY_EMOJI[analysis.severity]} Severidade: ${chalk.bold(analysis.severity.toUpperCase())}`);
  console.log(`⚠️  ${analysis.issues.length} problema(s) encontrado(s)`);
  console.log(`💡 ${analysis.suggestions.length} sugestão(ões) de melhoria\n`);

  return filepath;
}
