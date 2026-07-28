import { Command } from "commander";
import chalk from "chalk";
import { getSupabase } from "../ai/supabaseClient.js";
import { segmentDiff, CodeChunk } from "../ai/segmentDiff.js";
import { embedText, getEmbeddingDimensions } from "../ai/embed.js";
import { SourceOptions, resolveSources, validateSourceOptions } from "../core/inputSource.js";
import { DiffSource } from "../core/gitDiff.js";

interface CompareOptions extends SourceOptions {
  text?: string[];
  threshold?: string;
  count?: string;
  json?: boolean;
}

/** Uma diretriz retornada pela RPC match_guidelines. */
interface GuidelineMatch {
  id: string;
  content: string;
  category: string | null;
  author: string | null;
  similarity: number;
}

/** Um chunk já comparado contra o banco de diretrizes. */
interface ComparedChunk extends CodeChunk {
  diretrizes: GuidelineMatch[];
  embedding: number[];
}

/**
 * Similaridade mínima padrão. Deliberadamente BAIXA: os testes mostraram que as
 * faixas de acerto e de erro se sobrepõem, então o vetor serve para RECUPERAR
 * candidatos (recall), não para julgar. Ajustável via --threshold.
 */
const DEFAULT_THRESHOLD = 0.65;
const DEFAULT_COUNT = 3;

/**
 * Testa a conexão com o Supabase chamando a RPC com um vetor zerado.
 * Falha cedo, antes de gastar quota da IA.
 */
async function checkConnection(): Promise<void> {
  const { error } = await getSupabase().rpc("match_guidelines", {
    query_embedding: new Array(getEmbeddingDimensions()).fill(0),
    match_threshold: DEFAULT_THRESHOLD,
    match_count: 1,
  });

  if (error) {
    throw new Error(`Falha ao conectar no Supabase: ${error.message}`);
  }
}

/**
 * Busca no Supabase as diretrizes mais parecidas com um vetor.
 */
async function matchGuidelines(
  embedding: number[],
  threshold: number,
  count: number
): Promise<GuidelineMatch[]> {
  const { data, error } = await getSupabase().rpc("match_guidelines", {
    query_embedding: embedding,
    match_threshold: threshold,
    match_count: count,
  });

  if (error) {
    throw new Error(`Erro na RPC match_guidelines: ${error.message}`);
  }
  return (data ?? []) as GuidelineMatch[];
}

/**
 * Converte uma opção numérica da linha de comando.
 * @returns o número, o padrão se a opção foi omitida, ou null se for inválida
 */
function parseNumberOption(raw: string | undefined, fallback: number): number | null {
  if (raw === undefined) return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Colore o score conforme a faixa de similaridade. */
function colorForScore(similarity: number) {
  if (similarity >= 0.8) return chalk.green;
  if (similarity >= 0.7) return chalk.cyan;
  return chalk.gray;
}

/** Imprime as diretrizes casadas de um chunk. */
function printMatches(diretrizes: GuidelineMatch[], threshold: number): void {
  if (diretrizes.length === 0) {
    console.log(chalk.yellow(`      Nenhuma diretriz acima de ${threshold}.`));
    return;
  }
  for (const d of diretrizes) {
    const cor = colorForScore(d.similarity);
    console.log(cor(`      ${d.similarity.toFixed(4)}  ${d.category ?? "—"}  ${d.content}`));
  }
}

export const compareCommand = new Command("compare")
  .description("Compara código (arquivo, commits ou branches) com as diretrizes armazenadas no Supabase")
  .option("--file <path...>", "Um ou mais arquivos a analisar")
  .option("--dir <path>", "Pasta a analisar (varre recursivamente)")
  .option("--commit <sha...>", "Um ou mais commits (SHA)")
  .option("--base <branch>", "Branch base para comparação")
  .option("--head <branch>", "Branch head para comparação")
  .option("--text <texto...>", "Compara um texto direto, sem passar pela IA (depuração)")
  .option("--threshold <n>", `Similaridade mínima (padrão ${DEFAULT_THRESHOLD})`)
  .option("--count <n>", `Diretrizes por trecho (padrão ${DEFAULT_COUNT})`)
  .option("--json", "Imprime o resultado completo em JSON")
  .action(async (options: CompareOptions) => {
    // Toda a validação de entrada vem ANTES de abrir conexão: evita round-trip
    // inútil e encerra o processo sem handles abertos (que travam a saída no Windows).
    const threshold = parseNumberOption(options.threshold, DEFAULT_THRESHOLD);
    const count = parseNumberOption(options.count, DEFAULT_COUNT);
    if (threshold === null || count === null) {
      console.error(chalk.red("❌ --threshold e --count precisam ser números."));
      process.exit(1);
    }

    const modoTexto = !!options.text?.length;
    if (!modoTexto) {
      const validationError = validateSourceOptions(options);
      if (validationError) {
        console.error(chalk.red(`❌ ${validationError}`));
        process.exit(1);
      }
    }

    console.log(chalk.blue("🔌 Verificando conexão com o Supabase..."));
    try {
      await checkConnection();
      console.log(chalk.green("✅ Conexão OK.\n"));
    } catch (error) {
      console.error(chalk.red(`❌ ${error instanceof Error ? error.message : String(error)}`));
      process.exitCode = 1;
      return;
    }

    // Modo depuração: compara um texto direto, sem gastar quota de geração.
    if (modoTexto) {
      const texto = options.text!.join(" ");
      console.log(chalk.blue(`🔢 Comparando o texto: "${texto}"\n`));
      try {
        const embedding = await embedText(texto);
        const diretrizes = await matchGuidelines(embedding, threshold, count);
        printMatches(diretrizes, threshold);
      } catch (error) {
        console.error(chalk.red(`❌ ${error instanceof Error ? error.message : String(error)}`));
        process.exitCode = 1;
      }
      return;
    }

    let sources: DiffSource[];
    try {
      sources = resolveSources(options);
    } catch (error) {
      console.error(chalk.red(`❌ ${error instanceof Error ? error.message : String(error)}`));
      process.exitCode = 1;
      return;
    }

    if (sources.length === 0) {
      console.log(chalk.yellow("Nenhum código encontrado nas origens informadas."));
      return;
    }

    console.log(chalk.cyan(`📌 ${sources.length} origem(ns):`));
    for (const s of sources) {
      console.log(chalk.gray(`   • ${s.label} (${s.diff.split("\n").length} linhas)`));
    }
    console.log();

    // Segmentação em chunks pela IA
    console.log(chalk.blue("🧩 Segmentando o código com a IA..."));
    const chunks: CodeChunk[] = [];
    for (const source of sources) {
      try {
        chunks.push(...(await segmentDiff(source.label, source.diff)));
      } catch (error) {
        const motivo = error instanceof Error ? error.message : String(error);
        console.error(chalk.red(`❌ ${source.label}: ${motivo}`));
      }
    }

    if (chunks.length === 0) {
      console.log(chalk.yellow("Nenhum trecho de código relevante identificado."));
      return;
    }
    console.log(chalk.green(`✅ ${chunks.length} trecho(s) identificado(s).`));

    // Embedding + match de cada chunk
    console.log(chalk.blue(`🔎 Comparando com as diretrizes (threshold ${threshold})...\n`));
    const comparados: ComparedChunk[] = [];
    for (const chunk of chunks) {
      try {
        // taskType QUERY (padrão): este é o lado "consulta" do par de recuperação.
        const embedding = await embedText(chunk.descricaoTecnica);
        const diretrizes = await matchGuidelines(embedding, threshold, count);
        comparados.push({ ...chunk, diretrizes, embedding });
      } catch (error) {
        const motivo = error instanceof Error ? error.message : String(error);
        console.warn(chalk.yellow(`⚠️  Falha ao comparar trecho de '${chunk.arquivo}': ${motivo}`));
      }
    }

    if (options.json) {
      console.log(JSON.stringify(comparados, null, 2));
      return;
    }

    comparados.forEach((c, i) => {
      console.log(chalk.bold.white(`  [${i + 1}] ${c.arquivo}`));
      console.log(chalk.gray(`      Funcionalidade: ${c.funcionalidade}`));
      console.log(chalk.gray(`      Técnica: ${c.descricaoTecnica}`));
      printMatches(c.diretrizes, threshold);
      console.log();
    });

    const semDiretriz = comparados.filter((c) => c.diretrizes.length === 0).length;
    console.log(
      chalk.cyan(
        `📊 ${comparados.length} trecho(s) comparado(s) — ${comparados.length - semDiretriz} com diretriz, ${semDiretriz} sem.`
      )
    );
    console.log(
      chalk.gray("   O score mede RELEVÂNCIA (o quanto o trecho se parece com a diretriz), não aprovação.")
    );
  });
