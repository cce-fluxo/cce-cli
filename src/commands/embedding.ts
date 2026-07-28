import { Command } from "commander";
import chalk from "chalk";
import { writeFileSync } from "fs";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { TaskType } from "@google/generative-ai";
import { segmentDiff } from "../ai/segmentDiff.js";
import { embedText } from "../ai/embed.js";
import { SourceOptions, resolveSources, validateSourceOptions } from "../core/inputSource.js";

interface EmbeddingOptions extends SourceOptions {
  category?: string;
  author?: string;
  out?: string;
}

/** Uma linha pronta para virar registro na tabela `cce_guidelines`. */
interface GuidelineRow {
  content: string;
  category: string;
  author: string;
  embedding: number[];
}

/**
 * Escapa um valor para uma célula CSV (RFC 4180): envolve em aspas se houver
 * vírgula, aspas ou quebra de linha, dobrando as aspas internas.
 */
function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Serializa um vetor no formato que o pgvector aceita em CSV: "[a,b,c]". */
function embeddingCell(embedding: number[]): string {
  return csvCell(`[${embedding.join(",")}]`);
}

/**
 * Decide onde salvar o CSV: usa --out se informado; senão, pergunta no terminal
 * (com um padrão sugerido). Fora de um terminal interativo, cai no padrão.
 */
async function resolveOutPath(options: EmbeddingOptions): Promise<string> {
  const fallback = "guidelines.csv";
  if (options.out) return options.out;
  if (!stdin.isTTY) return fallback;

  const rl = createInterface({ input: stdin, output: stdout });
  const answer = await rl.question(chalk.cyan(`💾 Onde salvar o CSV? [${fallback}] `));
  rl.close();
  return answer.trim() || fallback;
}

export const embeddingCommand = new Command("embedding")
  .description(
    "Gera um CSV com a descrição técnica de cada trecho e seu vetor, pronto pra importar na tabela cce_guidelines do Supabase"
  )
  .option("--file <path...>", "Um ou mais arquivos de referência")
  .option("--dir <path>", "Pasta com arquivos de referência (varre recursivamente)")
  .option("--commit <sha...>", "Um ou mais commits (SHA)")
  .option("--base <branch>", "Branch base para comparação")
  .option("--head <branch>", "Branch head para comparação")
  .option("--category <cat>", "Categoria: BACKEND, FRONTEND ou REQUISICAO (opcional)")
  .option("--author <name>", "Autor das diretrizes", "cce")
  .option("--out <path>", "Caminho do CSV de saída (se omitido, o comando pergunta)")
  .action(async (options: EmbeddingOptions) => {
    const validationError = validateSourceOptions(options);
    if (validationError) {
      console.error(chalk.red(`❌ ${validationError}`));
      process.exit(1);
    }

    let sources;
    try {
      sources = resolveSources(options);
    } catch (error) {
      console.error(chalk.red(`❌ ${error instanceof Error ? error.message : String(error)}`));
      process.exit(1);
    }

    if (sources.length === 0) {
      console.log(chalk.yellow("Nenhum código encontrado nas origens informadas."));
      return;
    }

    console.log(chalk.cyan(`📌 ${sources.length} origem(ns):`));
    for (const s of sources) {
      console.log(chalk.gray(`   • ${s.label}`));
    }
    console.log();

    const rows: GuidelineRow[] = [];

    for (const source of sources) {
      console.log(chalk.blue(`🧩 Descrevendo ${source.label}...`));

      let chunks;
      try {
        chunks = await segmentDiff(source.label, source.diff);
      } catch (error) {
        const motivo = error instanceof Error ? error.message : String(error);
        console.warn(chalk.yellow(`⚠️  Falha ao descrever '${source.label}': ${motivo}`));
        continue;
      }

      for (const chunk of chunks) {
        try {
          // taskType DOCUMENT: este é o lado "armazenado" do par de recuperação.
          const embedding = await embedText(chunk.descricaoTecnica, TaskType.RETRIEVAL_DOCUMENT);
          rows.push({
            content: chunk.descricaoTecnica,
            category: options.category ?? "",
            author: options.author ?? "cce",
            embedding,
          });
        } catch (error) {
          const motivo = error instanceof Error ? error.message : String(error);
          console.warn(chalk.yellow(`⚠️  Falha ao embeddar chunk de '${source.label}': ${motivo}`));
        }
      }
    }

    if (rows.length === 0) {
      console.log(chalk.yellow("Nenhuma diretriz gerada (sem código relevante ou quota esgotada)."));
      return;
    }

    // Colunas alinhadas com a tabela cce_guidelines; id/created_at ficam a cargo
    // dos defaults do banco (gen_random_uuid()/now()).
    const header = "content,category,author,embedding";
    const lines = rows.map((r) =>
      [csvCell(r.content), csvCell(r.category), csvCell(r.author), embeddingCell(r.embedding)].join(",")
    );
    const csv = [header, ...lines].join("\n") + "\n";

    const outPath = await resolveOutPath(options);
    writeFileSync(outPath, csv, "utf-8");

    console.log(
      chalk.green(`\n✅ ${rows.length} diretriz(es) gravada(s) em ${outPath} (dim ${rows[0].embedding.length}).`)
    );
    console.log(chalk.gray("   Importe no Supabase: Table Editor → cce_guidelines → Insert → Import data from CSV."));
  });
