import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { DiffSource, collectDiffs, isCodeFile, codeToSyntheticDiff } from "./gitDiff.js";

/**
 * Opções de entrada aceitas pelos comandos `embedding` e `compare`.
 * As famílias podem ser combinadas (ex.: arquivos + commits na mesma execução).
 */
export interface SourceOptions {
  /** Um ou mais arquivos avulsos */
  file?: string[];
  /** Pasta varrida recursivamente */
  dir?: string;
  /** Um ou mais commits (SHA) */
  commit?: string[];
  /** Branch base (usar junto com head) */
  base?: string;
  /** Branch head (usar junto com base) */
  head?: string;
}

/** Pastas nunca varridas ao procurar código. */
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".next"]);

/**
 * Percorre um diretório recursivamente acumulando os caminhos dos arquivos.
 */
function walkDir(dir: string, found: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walkDir(full, found);
    } else {
      found.push(full);
    }
  }
}

/**
 * Coleta os arquivos indicados por --file/--dir, mantendo apenas código-fonte.
 * @returns caminhos únicos, já filtrados por isCodeFile
 */
function gatherFiles(options: SourceOptions): string[] {
  const found: string[] = [];

  if (options.file) {
    found.push(...options.file);
  }
  if (options.dir) {
    walkDir(options.dir, found);
  }

  return [...new Set(found)].filter(isCodeFile);
}

/**
 * Valida as opções de entrada.
 * @returns mensagem de erro, ou null se estiver tudo certo
 */
export function validateSourceOptions(options: SourceOptions): string | null {
  const hasFile = !!(options.file?.length || options.dir);
  const hasCommit = !!options.commit?.length;
  const hasRange = !!(options.base || options.head);

  if (!hasFile && !hasCommit && !hasRange) {
    return "Informe uma entrada: --file <path...>, --dir <path>, --commit <sha...> ou --base <branch> --head <branch>.";
  }
  if (hasRange && (!options.base || !options.head)) {
    return "Para comparar branches é preciso informar --base e --head juntos.";
  }
  return null;
}

/**
 * Resolve as opções de entrada numa lista uniforme de diffs.
 * Arquivos avulsos viram diff SINTÉTICO (todas as linhas como adição), de modo
 * que arquivo, commit e branch sigam exatamente o mesmo pipeline depois daqui.
 * @returns lista de diffs não vazios, um por origem
 * @throws Error se um commit/branch não existir
 */
export function resolveSources(options: SourceOptions): DiffSource[] {
  const sources: DiffSource[] = [];

  for (const file of gatherFiles(options)) {
    try {
      const content = readFileSync(file, "utf-8");
      sources.push({ label: file, diff: codeToSyntheticDiff(file, content) });
    } catch (error) {
      const motivo = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️  Não consegui ler '${file}': ${motivo}`);
    }
  }

  sources.push(...collectDiffs(options));

  return sources.filter((s) => s.diff.trim().length > 0);
}
