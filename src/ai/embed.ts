import { TaskType } from "@google/generative-ai";
import { getEmbeddingModel } from "./geminiClient.js";
import { loadConfig } from "../config/config.js";

/**
 * Dimensão de saída do embedding (deve bater com a coluna `embedding` no Supabase).
 * Padrão 768; configurável via `cce config set embedding-dimensions <n>`.
 */
export function getEmbeddingDimensions(): number {
  const config = loadConfig();
  const raw = process.env.GEMINI_EMBEDDING_DIMENSIONS || config["embedding-dimensions"];
  const parsed = raw ? parseInt(String(raw), 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 768;
}

/**
 * Normaliza um vetor para comprimento unitário (L2).
 * O gemini-embedding-001 só retorna embeddings normalizados na dimensão máxima (3072);
 * para dimensões menores (ex.: 768) é preciso normalizar manualmente para a
 * similaridade de cosseno funcionar corretamente.
 */
function l2normalize(vector: number[]): number[] {
  const norm = Math.sqrt(vector.reduce((sum, x) => sum + x * x, 0));
  return norm === 0 ? vector : vector.map((x) => x / norm);
}

/**
 * Gera o embedding (vetor) de um texto usando o modelo de embedding do Gemini.
 * @param text - texto a ser embeddado (ex.: a descricaoTecnica de um chunk)
 * @param taskType - papel do texto no par de recuperação:
 *   - RETRIEVAL_QUERY (padrão): é a "consulta" — usado pelo CLI ao analisar código.
 *   - RETRIEVAL_DOCUMENT: é o "documento" armazenado — usado ao popular as diretrizes.
 *   Os dois lados PRECISAM usar o mesmo modelo/dimensão, só variando o papel.
 * @returns vetor normalizado com a dimensão configurada
 */
export async function embedText(
  text: string,
  taskType: TaskType = TaskType.RETRIEVAL_QUERY
): Promise<number[]> {
  const dimensions = getEmbeddingDimensions();

  const result = await getEmbeddingModel().embedContent({
    content: { role: "user", parts: [{ text }] },
    taskType,
    outputDimensionality: dimensions,
  });

  const values = result.embedding.values;
  return dimensions === 3072 ? values : l2normalize(values);
}
