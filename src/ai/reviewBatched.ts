import { reviewCode, ReviewResult } from "./reviewCode.js";

/**
 * Quantas requisições ao Gemini cada lote consome.
 * O reviewCode faz duas: a pré-análise (que gera a query do RAG) e o review final.
 */
export const CALLS_PER_BATCH = 2;

const ORDEM_SEVERIDADE: Record<ReviewResult["severity"], number> = {
  low: 0,
  medium: 1,
  high: 2,
};

/** Remove itens repetidos ignorando caixa e espaços, preservando o texto original. */
function semDuplicatas(itens: string[]): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];

  for (const item of itens) {
    const chave = item.trim().toLowerCase();
    if (chave.length > 0 && !vistos.has(chave)) {
      vistos.add(chave);
      resultado.push(item);
    }
  }
  return resultado;
}

/**
 * Junta os resultados dos lotes num único relatório.
 * A severidade final é a MAIS ALTA encontrada: basta um lote crítico para o
 * conjunto ser crítico.
 */
export function mergeResults(resultados: ReviewResult[]): ReviewResult {
  const severity = resultados.reduce<ReviewResult["severity"]>(
    (maior, r) => (ORDEM_SEVERIDADE[r.severity] > ORDEM_SEVERIDADE[maior] ? r.severity : maior),
    "low"
  );

  return {
    summary: resultados
      .map((r, i) => `[Lote ${i + 1}/${resultados.length}] ${r.summary}`)
      .join("\n\n"),
    issues: semDuplicatas(resultados.flatMap((r) => r.issues ?? [])),
    suggestions: semDuplicatas(resultados.flatMap((r) => r.suggestions ?? [])),
    severity,
  };
}

/**
 * Analisa um diff já repartido, um lote por vez, e consolida o resultado.
 * Um lote que falha não derruba a análise inteira — os demais seguem.
 * @param batches - lotes produzidos por planBatches
 * @param onProgress - callback de status para o terminal
 * @throws Error se todos os lotes falharem
 */
export async function reviewBatches(
  batches: string[],
  onProgress?: (msg: string) => void
): Promise<ReviewResult> {
  const resultados: ReviewResult[] = [];
  const falhas: string[] = [];

  for (let i = 0; i < batches.length; i++) {
    if (onProgress) onProgress(`\n📦 Lote ${i + 1}/${batches.length}`);

    try {
      resultados.push(await reviewCode(batches[i], onProgress));
    } catch (error) {
      const motivo = error instanceof Error ? error.message : String(error);
      falhas.push(`Lote ${i + 1}: ${motivo}`);
      if (onProgress) onProgress(`⚠️  Lote ${i + 1} falhou: ${motivo}`);
    }
  }

  if (resultados.length === 0) {
    throw new Error(`Todos os lotes falharam.\n${falhas.join("\n")}`);
  }

  const consolidado = mergeResults(resultados);

  // Lotes perdidos viram um aviso dentro do próprio relatório, para o resultado
  // não parecer completo quando não é.
  if (falhas.length > 0) {
    consolidado.issues.unshift(
      `⚠️ ${falhas.length} de ${batches.length} lote(s) não foram analisados: ${falhas.join(" | ")}`
    );
  }

  return consolidado;
}
