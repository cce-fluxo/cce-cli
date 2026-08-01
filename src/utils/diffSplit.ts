/**
 * Repartição de diffs grandes em lotes que cabem numa requisição da IA.
 *
 * O problema: um diff de branch pode ter milhares de linhas e não cabe em um único
 * prompt. A solução é quebrá-lo em pedaços coesos — por arquivo e, se ainda for grande,
 * por hunk — e depois reagrupar pedaços pequenos para não desperdiçar requisições.
 */

/** Tamanho máximo, em caracteres, de cada lote enviado à IA. */
export const MAX_BATCH_CHARS = 15000;

/** Extensões consideradas código-fonte. O resto (lock, json, md, imagens) é descartado. */
const CODE_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs",
  "vue", "svelte",
  "py", "java", "go", "rb", "rs", "php", "kt", "swift", "scala", "dart",
  "c", "cc", "cpp", "h", "hpp", "cs",
  "css", "scss", "sass", "less", "html",
]);

export interface FileDiff {
  arquivo: string;
  diff: string;
}

export interface BatchPlan {
  /** Lotes prontos para envio; cada um cabe em MAX_BATCH_CHARS */
  batches: string[];
  /** Arquivos de código que entraram na análise */
  arquivosAnalisados: string[];
  /** Arquivos descartados por não serem código-fonte */
  arquivosIgnorados: string[];
  /** Total de caracteres que serão efetivamente enviados */
  totalChars: number;
}

/** Diz se o caminho é de um arquivo de código-fonte, pela extensão. */
export function isCodeFile(arquivo: string): boolean {
  const ext = arquivo.split(".").pop()?.toLowerCase() ?? "";
  return CODE_EXTENSIONS.has(ext);
}

/**
 * Quebra um diff unified em um pedaço por arquivo.
 * O lookahead divide ANTES de cada 'diff --git' sem consumir o texto, então cada
 * pedaço mantém o próprio cabeçalho e continua sendo um diff válido.
 */
export function splitDiffByFile(diff: string): FileDiff[] {
  return diff
    .split(/^(?=diff --git )/m)
    .filter((secao) => secao.trim().length > 0)
    .map((secao) => {
      const match = secao.match(/^diff --git a\/(.+?) b\/(.+)$/m);
      return { arquivo: match ? match[2].trim() : "desconhecido", diff: secao };
    });
}

/**
 * Se o diff de um arquivo sozinho já estoura o limite, quebra por hunk (@@),
 * repetindo o cabeçalho em cada pedaço para que todos sigam parseáveis.
 */
function splitFileDiffIntoBatches(fileDiff: string, max: number): string[] {
  if (fileDiff.length <= max) return [fileDiff];

  const inicioHunks = fileDiff.search(/^@@ /m);
  if (inicioHunks === -1) return [fileDiff];

  const cabecalho = fileDiff.slice(0, inicioHunks);
  const hunks = fileDiff
    .slice(inicioHunks)
    .split(/^(?=@@ )/m)
    .filter((hunk) => hunk.trim().length > 0);

  const pedacos: string[] = [];
  let atual = "";

  for (const hunk of hunks) {
    if (atual && cabecalho.length + atual.length + hunk.length > max) {
      pedacos.push(cabecalho + atual);
      atual = "";
    }
    atual += hunk;
  }
  if (atual) pedacos.push(cabecalho + atual);

  return pedacos;
}

/**
 * Monta o plano de envio de um diff: descarta o que não é código, quebra o que é
 * grande demais e reagrupa os pedaços pequenos para gastar o mínimo de requisições.
 * @param diff - diff unified completo
 * @param max - teto de caracteres por lote
 */
export function planBatches(diff: string, max: number = MAX_BATCH_CHARS): BatchPlan {
  const arquivos = splitDiffByFile(diff);
  const codigo = arquivos.filter((f) => isCodeFile(f.arquivo));
  const ignorados = arquivos.filter((f) => !isCodeFile(f.arquivo)).map((f) => f.arquivo);

  // 1. Cada arquivo vira uma ou mais unidades que cabem no limite
  const unidades: string[] = [];
  for (const arquivo of codigo) {
    unidades.push(...splitFileDiffIntoBatches(arquivo.diff, max));
  }

  // 2. Unidades pequenas são empacotadas juntas (menos requisições)
  const batches: string[] = [];
  let atual = "";

  for (const unidade of unidades) {
    if (atual && atual.length + unidade.length > max) {
      batches.push(atual);
      atual = "";
    }
    atual += (atual ? "\n\n" : "") + unidade;
  }
  if (atual) batches.push(atual);

  return {
    batches,
    arquivosAnalisados: codigo.map((f) => f.arquivo),
    arquivosIgnorados: ignorados,
    totalChars: batches.reduce((soma, b) => soma + b.length, 0),
  };
}
