import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { pipeline } from "@xenova/transformers";

// Configurações do Supabase para o Banco de Dados Vetorial da CCE
const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SUPABASE_KEY = process.env.SUPABASE_KEY || "";

let supabaseInstance: SupabaseClient | null = null;
let embeddingPipeline: any = null;

export interface RagChunk {
  id: number;
  title: string;
  level: number;
  content: string;
  similarity: number;
}

/**
  Retorna o cliente do Supabase (singleton).
 */
function getSupabaseClient(): SupabaseClient {
  if (!supabaseInstance) {
    supabaseInstance = createClient(SUPABASE_URL, SUPABASE_KEY);
  }
  return supabaseInstance;
}

/**
  Gera o embedding de 384 dimensões para o texto usando o modelo 'all-MiniLM-L6-v2'.
 */
async function generateEmbedding(text: string): Promise<number[]> {
  if (!embeddingPipeline) {
    embeddingPipeline = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  const output = await embeddingPipeline(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

/**
  Consulta o banco vetorial do Supabase e retorna os trechos mais semelhantes ao termo de busca.
  @param query - Texto ou termo de busca semântica
  @param topK - Quantidade de trechos a retornar (padrão: 3)
  @param threshold - Limiar mínimo de similaridade (padrão: 0.3)
 */
export async function searchCceKnowledge(
  query: string,
  topK: number = 3,
  threshold: number = 0.3
): Promise<RagChunk[]> {
  try {
    const embedding = await generateEmbedding(query);
    const client = getSupabaseClient();

    const { data, error } = await client.rpc("match_rag_documents", {
      query_embedding: embedding,
      match_threshold: threshold,
      match_count: topK,
    });

    if (error) {
      console.warn("⚠️ Aviso: Falha ao consultar base de conhecimento RAG:", error.message);
      return [];
    }

    return (data as RagChunk[]) || [];
  } catch (err) {
    console.warn("⚠️ Aviso: Erro ao conectar ao RAG Supabase:", err instanceof Error ? err.message : String(err));
    return [];
  }
}

/**
  Retorna o contexto formatado em Markdown para inclusão em prompts de IA.
 */
export async function getFormattedRagContext(query: string, topK: number = 3): Promise<string> {
  const chunks = await searchCceKnowledge(query, topK);
  if (chunks.length === 0) return "";

  const formatted = chunks
    .map(
      (chunk, i) =>
        `--- DIRETRIZ CCE [${i + 1}]: ${chunk.title} (Relevância: ${(chunk.similarity * 100).toFixed(1)}%) ---\n${chunk.content}`
    )
    .join("\n\n");

  return `\n=== DIRETRIZES TÉCNICAS E PADRÕES OFICIAIS DA CCE (RAG) ===\n${formatted}\n=======================================================\n`;
}
