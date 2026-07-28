import { getModel } from "./geminiClient.js";
import { splitDiffByFile, splitFileDiffIntoBatches, isCodeFile } from "../core/gitDiff.js";

export interface CodeChunk {
  /** Caminho do arquivo a que o trecho pertence */
  arquivo: string;
  /** O trecho de código adicionado/alterado (só o código relevante) */
  codigo: string;
  /**
   * Descrição TÉCNICA do trecho — nomeia as bibliotecas/APIs usadas (Formik, Yup,
   * React Query...) e os padrões de estilo presentes (any, enum, interface vs type,
   * console.log, tratamento de erro, async/await).
   * É este texto que será transformado em embedding para casar com as diretrizes.
   */
  descricaoTecnica: string;
  /** O que o trecho faz do ponto de vista funcional/negócio (1 frase) */
  funcionalidade: string;
}

interface SegmentResponse {
  chunks: CodeChunk[];
}

/**
 * Tamanho máximo (em caracteres) de cada lote enviado à IA.
 * Mantém a SAÍDA (JSON) dentro do limite de tokens, evitando truncamento,
 * ao mesmo tempo em que agrupa vários arquivos por chamada (economiza quota).
 */
const MAX_BATCH_CHARS = 15000;

/**
 * Constrói o prompt que instrui o Gemini a quebrar um diff em chunks.
 */
function buildSegmentPrompt(label: string, diff: string): string {
  return `
Você é um engenheiro de software sênior especializado em análise de código TypeScript/JavaScript.

Sua tarefa: ler o DIFF Git abaixo (origem: ${label}) e quebrá-lo em CHUNKS lógicos.
Cada chunk é um trecho coeso de código adicionado ou alterado (uma função, um método,
uma classe, um bloco de configuração, etc.). Ignore linhas removidas e ruído (imports triviais,
formatação). Foque no código NOVO ou MODIFICADO que tem significado.

Para CADA chunk, produza:
- "arquivo": o caminho do arquivo (extraído do cabeçalho do diff).
- "codigo": apenas o código relevante do trecho (sem os marcadores +/- do diff).
- "descricaoTecnica": descrição TÉCNICA CONCISA do trecho (NO MÁXIMO 2 frases curtas),
  enfatizando os PADRÕES e o ESTILO de código presentes. É OBRIGATÓRIO:
  (a) citar NOMINALMENTE toda biblioteca/framework usado no trecho (ex.: Formik, Yup, Zod,
      react-hook-form, React Query, Axios, Prisma) E os identificadores-chave que aparecem
      (ex.: yup.object().shape, useForm, zodResolver, useMutation). Se o trecho não usar
      nenhuma biblioteca externa, escreva "sem bibliotecas externas";
  (b) citar os aspectos de estilo que REALMENTE aparecem, dentre: uso de 'any', declaração
      de 'enum', 'interface' vs 'type', notação de array (T[] vs Array<T>), uso de
      'console.log', tratamento de erros, async/await, injeção de dependências.
  Seja direto e específico sobre a NATUREZA técnica — NÃO escreva parágrafos longos,
  NÃO explique o que o código faz aqui (isso vai em "funcionalidade").
- "funcionalidade": em 1 frase, o que o trecho faz do ponto de vista funcional.

REGRAS:
- Escreva TODOS os textos em PORTUGUÊS DO BRASIL, mesmo que o código esteja em inglês.
- Responda APENAS com JSON válido, sem marcadores de código (sem \`\`\`).
- Formato exato:
{
  "chunks": [
    {
      "arquivo": "caminho/do/arquivo.ts",
      "codigo": "...",
      "descricaoTecnica": "...",
      "funcionalidade": "..."
    }
  ]
}
- Se o diff não tiver código relevante, retorne { "chunks": [] }.

DIFF:
\`\`\`diff
${diff}
\`\`\`
`;
}

/**
 * Remove marcadores markdown de blocos de código de uma resposta da IA
 * (defensivo — com responseMimeType JSON normalmente não aparecem).
 */
function stripMarkdownFences(text: string): string {
  return text
    .replace(/^```(?:json)?\s*\n?/gm, "")
    .replace(/\n?```\s*$/gm, "")
    .trim();
}

/**
 * Envia o diff de UM arquivo ao Gemini e retorna os chunks daquele arquivo.
 * Usa responseMimeType JSON para garantir saída parseável e maxOutputTokens alto.
 */
async function segmentFileDiff(label: string, fileDiff: string): Promise<CodeChunk[]> {
  const prompt = buildSegmentPrompt(label, fileDiff);

  const result = await getModel().generateContent({
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    generationConfig: {
      responseMimeType: "application/json",
      // limite alto para evitar truncamento do JSON de saída em arquivos com muitos chunks
      maxOutputTokens: 16384,
      // temperature 0: descrição quase determinística → score de match estável entre execuções
      temperature: 0,
    },
  });

  const response = await result.response;
  const text = stripMarkdownFences(response.text());

  if (!text) return [];

  const parsed = JSON.parse(text) as SegmentResponse;
  if (!parsed.chunks || !Array.isArray(parsed.chunks)) {
    return [];
  }
  return parsed.chunks.filter((c) => c.codigo && c.codigo.trim().length > 0);
}

/**
 * Agrupa os diffs em lotes por tamanho, sem exceder MAX_BATCH_CHARS por lote.
 * - Cada arquivo é uma unidade; arquivos grandes são quebrados por hunk antes.
 * - Várias unidades pequenas são empacotadas na mesma chamada (economiza requisições).
 * @returns lista de lotes; cada lote é um ou mais diffs concatenados
 */
function buildSizedBatches(diff: string): string[] {
  const fileDiffs = splitDiffByFile(diff);

  // 0. Descarta arquivos que não são código (package.json, .lock, .md, imagens...)
  //    ANTES de gastar quota da IA — as diretrizes são sobre código-fonte.
  const codeDiffs = fileDiffs.filter((f) => isCodeFile(f.arquivo));

  // 1. Quebra cada arquivo em unidades que cabem no limite
  const units: string[] = [];
  for (const file of codeDiffs) {
    for (const piece of splitFileDiffIntoBatches(file.diff, MAX_BATCH_CHARS)) {
      units.push(piece);
    }
  }

  // 2. Empacota unidades em lotes até o limite (vários arquivos por chamada)
  const batches: string[] = [];
  let current = "";
  for (const unit of units) {
    if (current && current.length + unit.length > MAX_BATCH_CHARS) {
      batches.push(current);
      current = "";
    }
    current += (current ? "\n\n" : "") + unit;
  }
  if (current) batches.push(current);

  return batches;
}

/**
 * Segmenta um diff em chunks usando o Gemini.
 * Agrupa os diffs em lotes por TAMANHO: junta vários arquivos numa mesma chamada
 * (economiza requisições/quota) sem estourar o limite de tokens de saída (evita truncamento).
 * @param label - rótulo da origem do diff (commit/branch), usado no prompt
 * @param diff - conteúdo do diff em formato unified
 * @returns lista de chunks; array vazio se não houver código relevante
 */
export async function segmentDiff(label: string, diff: string): Promise<CodeChunk[]> {
  if (!diff || diff.trim().length === 0) {
    return [];
  }

  const batches = buildSizedBatches(diff);
  const allChunks: CodeChunk[] = [];

  for (let i = 0; i < batches.length; i++) {
    const batchLabel = batches.length > 1 ? `${label} (lote ${i + 1}/${batches.length})` : label;
    try {
      const chunks = await segmentFileDiff(batchLabel, batches[i]);
      allChunks.push(...chunks);
    } catch (error) {
      // Um lote com falha não deve derrubar a análise inteira — mostramos o motivo real
      const reason = error instanceof Error ? error.message : String(error);
      console.warn(`⚠️  Falha ao segmentar ${batchLabel}: ${reason}`);
    }
  }

  return allChunks;
}
