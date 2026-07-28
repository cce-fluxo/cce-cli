import { execSync } from "child_process";

export interface DiffSource {
  /** Rótulo legível da origem do diff (ex.: commit sha ou "main...feature") */
  label: string;
  /** Conteúdo do diff em formato unified */
  diff: string;
}

/**
 * Executa um comando git e retorna a saída como string.
 * @throws Error com mensagem amigável se o comando falhar
 */
function runGit(args: string): string {
  try {
    return execSync(`git ${args}`, { encoding: "utf-8", maxBuffer: 50 * 1024 * 1024 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Falha ao executar 'git ${args}': ${message}`);
  }
}

/**
 * Verifica se um commit/ref existe no repositório.
 */
function refExists(ref: string): boolean {
  try {
    execSync(`git rev-parse --verify --quiet "${ref}^{commit}"`, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/**
 * Obtém o diff de um único commit (comparando com seu pai).
 * @param sha - SHA (ou ref) do commit
 */
export function getCommitDiff(sha: string): DiffSource {
  if (!refExists(sha)) {
    throw new Error(`Commit não encontrado: ${sha}`);
  }
  // git show traz o diff do commit vs seu pai, sem o corpo da mensagem no formato patch
  const diff = runGit(`show ${sha} --format="" --no-color`);
  return { label: sha, diff: diff.trim() };
}

/**
 * Obtém o diff entre duas branches usando merge-base (base...head),
 * ou seja, apenas o que head introduziu em relação a base.
 * @param base - branch base
 * @param head - branch head
 */
export function getBranchDiff(base: string, head: string): DiffSource {
  if (!refExists(base)) {
    throw new Error(`Branch base não encontrada: ${base}`);
  }
  if (!refExists(head)) {
    throw new Error(`Branch head não encontrada: ${head}`);
  }
  const diff = runGit(`diff ${base}...${head} --no-color`);
  return { label: `${base}...${head}`, diff: diff.trim() };
}

export interface FileDiff {
  /** Caminho do arquivo (lado "b" do diff) */
  arquivo: string;
  /** Diff apenas deste arquivo */
  diff: string;
}

/**
 * Extensões de arquivos de CÓDIGO que vale a pena mandar pra IA analisar.
 * Qualquer arquivo fora dessa lista (package.json, .lock, .md, imagens, etc.)
 * é descartado antes de gastar quota — as diretrizes são sobre código-fonte.
 */
const CODE_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs",
  "vue", "svelte",
  "py", "java", "go", "rb", "rs", "php", "kt", "swift", "scala", "dart",
  "c", "cc", "cpp", "h", "hpp", "cs",
  "css", "scss", "sass", "less", "html",
]);

/**
 * Diz se um caminho de arquivo é código-fonte (deve ir para a IA).
 * Baseia-se na extensão; arquivos sem extensão reconhecida são ignorados.
 * @param arquivo - caminho do arquivo (lado "b" do diff)
 */
export function isCodeFile(arquivo: string): boolean {
  const ext = arquivo.split(".").pop()?.toLowerCase() ?? "";
  return CODE_EXTENSIONS.has(ext);
}

/**
 * Transforma um arquivo de código cru num diff unified SINTÉTICO (todas as
 * linhas como adições). Serve para reaproveitar o mesmo `segmentDiff` da análise
 * ao popular as diretrizes — assim a descrição do código de referência é gerada
 * exatamente pelo mesmo prompt/modelo da consulta (simetria query x document).
 * @param arquivo - caminho a exibir no cabeçalho do diff
 * @param content - conteúdo integral do arquivo
 */
export function codeToSyntheticDiff(arquivo: string, content: string): string {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const body = lines.map((l) => `+${l}`).join("\n");
  return (
    `diff --git a/${arquivo} b/${arquivo}\n` +
    `--- /dev/null\n` +
    `+++ b/${arquivo}\n` +
    `@@ -0,0 +1,${lines.length} @@\n` +
    body
  );
}

/**
 * Quebra um diff unified em pedaços por arquivo.
 * Cada seção de arquivo em um diff git começa com "diff --git ...".
 * @param diff - diff unified completo
 * @returns lista de diffs por arquivo
 */
export function splitDiffByFile(diff: string): FileDiff[] {
  if (!diff.trim()) return [];

  // Divide mantendo o cabeçalho "diff --git" de cada seção
  const sections = diff.split(/^(?=diff --git )/m).filter((s) => s.trim().length > 0);

  return sections.map((section) => {
    // Extrai o caminho do lado "b/" do cabeçalho
    const match = section.match(/^diff --git a\/.+? b\/(.+)$/m);
    const arquivo = match ? match[1].trim() : "desconhecido";
    return { arquivo, diff: section.trim() };
  });
}

/**
 * Divide o diff de UM arquivo em lotes por hunk (blocos "@@ ... @@"),
 * mantendo o cabeçalho do arquivo em cada lote. Usado quando o diff de um
 * único arquivo é grande demais, evitando truncamento da resposta da IA.
 * @param fileDiff - diff de um único arquivo
 * @param maxChars - tamanho máximo (em caracteres) de cada lote
 * @returns lista de lotes; cada lote é um diff válido do mesmo arquivo
 */
export function splitFileDiffIntoBatches(fileDiff: string, maxChars: number = 12000): string[] {
  if (fileDiff.length <= maxChars) return [fileDiff];

  const firstHunkIdx = fileDiff.search(/^@@ /m);
  if (firstHunkIdx === -1) {
    // Sem hunks reconhecíveis (ex.: arquivo binário) — não dá pra dividir com segurança
    return [fileDiff];
  }

  const header = fileDiff.slice(0, firstHunkIdx);
  const hunks = fileDiff
    .slice(firstHunkIdx)
    .split(/^(?=@@ )/m)
    .filter((h) => h.trim().length > 0);

  const batches: string[] = [];
  let current = "";

  for (const hunk of hunks) {
    // Fecha o lote atual se adicionar este hunk estourar o limite
    if (current && header.length + current.length + hunk.length > maxChars) {
      batches.push(header + current);
      current = "";
    }
    current += hunk;
  }
  if (current) batches.push(header + current);

  return batches;
}

/**
 * Coleta os diffs de acordo com as opções fornecidas.
 * Aceita uma lista de commits OU um par base/head (validação feita antes).
 * @returns Lista de diffs, um por origem, ignorando os vazios.
 */
export function collectDiffs(options: {
  commit?: string[];
  base?: string;
  head?: string;
}): DiffSource[] {
  const sources: DiffSource[] = [];

  if (options.commit && options.commit.length > 0) {
    for (const sha of options.commit) {
      sources.push(getCommitDiff(sha));
    }
  } else if (options.base && options.head) {
    sources.push(getBranchDiff(options.base, options.head));
  }

  // Remove diffs vazios (ex.: commit sem alterações de código)
  return sources.filter((s) => s.diff.length > 0);
}
