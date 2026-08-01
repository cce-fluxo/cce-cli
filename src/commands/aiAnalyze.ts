import { Command } from "commander";
import fs from "fs";
import path from "path";
import chalk from "chalk";
import { select, confirm } from "@inquirer/prompts";
import { analyzeFileCode, reviewCode, ReviewResult } from "../ai/reviewCode.js";
import { displayReviewInTerminal, saveReviewAsMarkdown } from "../utils/reportUtils.js";
import { selectDiffInteractive } from "../utils/gitSelect.js";
import { planBatches } from "../utils/diffSplit.js";
import { reviewBatches, CALLS_PER_BATCH } from "../ai/reviewBatched.js";

async function navigateAndSelectFile(startDir: string): Promise<string | null> {
  let currentDir = startDir;
  
  while (true) {
    let items: fs.Dirent[];
    try {
      items = fs.readdirSync(currentDir, { withFileTypes: true });
    } catch (error) {
      console.log(chalk.red("\n❌ Não foi possível ler o diretório."));
      return null;
    }
    
    // Filtra pastas ignoradas
    const validItems = items.filter(i => !['node_modules', '.git', 'dist', '.cce'].includes(i.name));
    
    // Ordena: pastas primeiro, depois ordem alfabética
    validItems.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const choices = [];
    
    // Adiciona opção de voltar se não estivermos na raiz
    if (currentDir !== path.parse(currentDir).root) {
      choices.push({ name: chalk.blue("📁 .. (Voltar)"), value: "..", description: "Ir para diretório pai" });
    }
    
    for (const item of validItems) {
      choices.push({
        name: item.isDirectory() ? chalk.blue(`📁 ${item.name}`) : `📄 ${item.name}`,
        value: item.name,
        description: item.isDirectory() ? "Diretório" : "Arquivo"
      });
    }
    
    choices.push({ name: chalk.yellow("❌ Cancelar"), value: null });

    const displayDir = path.relative(process.cwd(), currentDir) || ".";
    
    const choice = await select({
      message: `Selecione um arquivo para analisar (${displayDir}):`,
      choices,
      pageSize: 15
    });

    if (choice === null) return null;
    
    if (choice === "..") {
      currentDir = path.dirname(currentDir);
      continue;
    }

    const selectedPath = path.join(currentDir, choice);
    const stat = fs.statSync(selectedPath);
    
    if (stat.isDirectory()) {
      currentDir = selectedPath;
    } else {
      return selectedPath;
    }
  }
}

export const aiAnalyzeCommand = new Command("ai:analyze")
  .alias("analyze")
  .description("Executa análise da IA em um arquivo ou em um diff, baseado nas diretrizes RAG da CCE")
  .argument("[arquivo]", "Caminho do arquivo a ser analisado (se omitido, abre o navegador interativo)")
  .option("--terminal", "Exibe resultado no terminal em vez de arquivo Markdown")
  .option("--diff", "Analisa um diff (branches, commit ou intervalo de commits) em vez de um arquivo")
  .action(async (arquivoArg, options) => {
    try {
      let analysis: ReviewResult;
      let sourceLabel: string;
      let sourceCode: string;

      if (options.diff) {
        if (arquivoArg) {
          console.log(chalk.yellow("⚠️  Com --diff o argumento de arquivo é ignorado."));
        }

        console.log(chalk.blue.bold("\n🔀 Seleção de Diff\n"));
        const selecao = await selectDiffInteractive();

        if (!selecao) {
          console.log(chalk.yellow("Operação cancelada pelo usuário."));
          return;
        }

        if (selecao.diff.trim().length === 0) {
          console.log(chalk.yellow(`\nNenhuma diferença encontrada em '${selecao.label}'.`));
          return;
        }

        console.log(chalk.cyan(`\n📌 Origem: ${chalk.bold(selecao.label)}`));
        console.log(
          chalk.gray(
            `   ${selecao.diff.split("\n").length} linhas de diff (${Math.round(selecao.diff.length / 1024)} KB)`
          )
        );

        const plano = planBatches(selecao.diff);

        if (plano.arquivosIgnorados.length > 0) {
          console.log(
            chalk.gray(
              `   ${plano.arquivosIgnorados.length} arquivo(s) fora da análise por não serem código: ${plano.arquivosIgnorados.join(", ")}`
            )
          );
        }

        if (plano.batches.length === 0) {
          console.log(chalk.yellow("\nNenhum arquivo de código-fonte neste diff. Nada a analisar."));
          return;
        }

        console.log(
          chalk.gray(
            `   ${plano.arquivosAnalisados.length} arquivo(s) de código, ${Math.round(plano.totalChars / 1024)} KB para a IA\n`
          )
        );

        // Diff grande não cabe em um prompt só: avisa quanto vai custar e pede confirmação
        // antes de gastar a cota, já que cada lote consome duas requisições.
        if (plano.batches.length > 1) {
          const requisicoes = plano.batches.length * CALLS_PER_BATCH;

          console.log(chalk.yellow("⚠️  Diff grande demais para uma única requisição."));
          console.log(chalk.yellow(`   Será dividido em ${plano.batches.length} lotes.`));
          console.log(
            chalk.yellow(
              `   Estimativa: ${requisicoes} requisições ao Gemini (${plano.batches.length} lotes × ${CALLS_PER_BATCH} — pré-análise + review).\n`
            )
          );

          const seguir = await confirm({
            message: `Continuar e gastar aproximadamente ${requisicoes} requisições?`,
            default: false,
          });

          if (!seguir) {
            console.log(chalk.yellow("Operação cancelada pelo usuário."));
            return;
          }
          console.log();
        }

        analysis =
          plano.batches.length === 1
            ? await reviewCode(plano.batches[0], (msg) => console.log(chalk.cyan(msg)))
            : await reviewBatches(plano.batches, (msg) => console.log(chalk.cyan(msg)));

        sourceLabel = `Diff Analisado: ${selecao.label}`;
        sourceCode = plano.batches.join("\n\n");
      } else {
        let targetFile = arquivoArg;

        if (!targetFile) {
          console.log(chalk.blue.bold("\n📂 Navegador de Arquivos da CCE\n"));
          const selected = await navigateAndSelectFile(process.cwd());
          if (!selected) {
            console.log(chalk.yellow("Operação cancelada pelo usuário."));
            return;
          }
          targetFile = selected;
        }

        const absolutePath = path.resolve(targetFile);

        if (!fs.existsSync(absolutePath)) {
          console.error(chalk.red(`\n❌ Arquivo não encontrado: ${absolutePath}`));
          process.exit(1);
        }

        if (fs.statSync(absolutePath).isDirectory()) {
          console.error(chalk.red(`\n❌ O caminho fornecido é um diretório. Forneça o caminho para um arquivo.`));
          process.exit(1);
        }

        const fileContent = fs.readFileSync(absolutePath, "utf-8");
        const fileName = path.basename(absolutePath);

        console.log(chalk.blue(`\n🔍 Iniciando análise do arquivo ${chalk.bold(fileName)}...\n`));

        analysis = await analyzeFileCode(fileName, fileContent, (msg) => {
          console.log(chalk.cyan(msg));
        });

        sourceLabel = `Arquivo Analisado: ${fileName}`;
        sourceCode = fileContent;
      }

      if (options.terminal) {
        displayReviewInTerminal(analysis);
      } else {
        saveReviewAsMarkdown(analysis, sourceLabel, sourceCode);
      }

      if (analysis.severity === "high") {
        console.log(chalk.bold.red("\n❌ Recomenda-se corrigir as violações antes de prosseguir."));
        process.exit(1);
      } else {
        console.log(chalk.bold.green("\n✅ Análise concluída."));
      }

    } catch (error) {
      if (error instanceof Error && error.name === "ExitPromptError") {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        process.exit(0);
      }
      console.error(chalk.bold.red("\n❌ Erro ao analisar arquivo:"), error instanceof Error ? error.message : String(error));
      process.exit(1);
    }
  });
