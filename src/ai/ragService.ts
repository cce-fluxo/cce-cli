import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { pipeline } from "@xenova/transformers";

let supabaseInstance: SupabaseClient | null = null;
let embeddingPipeline: any = null;

/** Bucket vetorial compartilhado pelas bases de conhecimento da CCE. */
export const VECTOR_BUCKET = "ragpadronizacao";
/** Índice das diretrizes técnicas (práticas de CCE). */
const RAG_INDEX = "ragacceurance";

export interface RagChunk {
  id: number;
  key?: string;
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
    const url = process.env.SUPABASE_URL || "";
    const key = process.env.SUPABASE_KEY || "";
    supabaseInstance = createClient(url, key);
  }
  return supabaseInstance;
}

/**
  Gera o embedding de 384 dimensões para o texto usando o modelo 'all-MiniLM-L6-v2'.
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  if (!embeddingPipeline) {
    embeddingPipeline = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2");
  }
  const output = await embeddingPipeline(text, { pooling: "mean", normalize: true });
  return Array.from(output.data);
}

/**
  Retorna o escopo do Vector Bucket (Storage) do Supabase, usado para operações de índice.
  @param bucket - Nome do bucket vetorial
 */
export function getVectorBucket(bucket: string): any {
  return (getSupabaseClient().storage as any).vectors.from(bucket);
}

/**
  Retorna o índice do Vector Bucket (Storage) do Supabase.
  @param bucket - Nome do bucket vetorial
  @param index - Nome do índice dentro do bucket
 */
export function getVectorIndex(bucket: string, index: string): any {
  return getVectorBucket(bucket).index(index);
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

    // Consultando no Vector Bucket (Storage)
    const index = getVectorIndex(VECTOR_BUCKET, RAG_INDEX);

    const { data, error } = await index.queryVectors({
      queryVector: { float32: embedding },
      topK: topK,
      returnDistance: true,
      returnMetadata: true,
    });

    if (error) {
      console.warn("⚠️ Aviso: Falha ao consultar base de conhecimento RAG (Bucket):", error.message);
      return [];
    }

    if (!data || !data.vectors) return [];

    // O Storage Vector geralmente retorna "distance" (cosseno). A similaridade será 1 - distance.
    const results: RagChunk[] = data.vectors
      .filter((v: any) => 1 - v.distance >= threshold)
      .map((v: any) => ({
        id: 0, // id não é tão relevante agora, mas mantemos o formato
        key: v.key, // Mapeamento correto da chave do Supabase Vector Bucket
        title: v.metadata.title,
        level: v.metadata.level,
        content: v.metadata.content,
        similarity: 1 - v.distance
      }));

    return results;
  } catch (err) {
    console.warn("⚠️ Aviso: Erro ao conectar ao RAG Supabase (Bucket):", err instanceof Error ? err.message : String(err));
    return [];
  }
}

/**
  Retorna o contexto formatado em Markdown para inclusão em prompts de IA.
  Filtra por relevância mínima (threshold) para garantir qualidade no prompt.
 */
export async function getFormattedRagContext(query: string, topK: number = 3, threshold: number = 0.45): Promise<string> {
  const chunks = await searchCceKnowledge(query, topK, threshold);
  if (chunks.length === 0) return "";

  const formatted = chunks
    .map(
      (chunk, i) =>
        `--- DIRETRIZ CCE [${i + 1}]: ${chunk.title} (Relevância: ${(chunk.similarity * 100).toFixed(1)}%) ---\n${chunk.content}`
    )
    .join("\n\n");

  return `\n=== DIRETRIZES TÉCNICAS E PADRÕES OFICIAIS DA CCE (RAG) ===\n${formatted}\n=======================================================\n`;
}

/**
  Insere uma nova diretriz no banco vetorial do Supabase.
  Gera o embedding antes de inserir na tabela rag_documents.
  @param title - Título da diretriz
  @param level - Nível de prioridade (ex: 1, 2, 3)
  @param content - Conteúdo textual completo em markdown
 */
export async function insertRagDocument(title: string, level: number, content: string): Promise<boolean> {
  try {
    const embedding = await generateEmbedding(content);

    // Sanitiza o título para ser usado como key
    const safeKey = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

    // Inserindo no Vector Bucket (Storage)
    const index = getVectorIndex(VECTOR_BUCKET, RAG_INDEX);

    const { error } = await index.putVectors({
      vectors: [{
        key: `doc-cli-${safeKey}-${Date.now()}`,
        data: { float32: embedding },
        metadata: { title, level, content }
      }]
    });

    if (error) {
      console.error("❌ Erro ao inserir documento no Supabase Vector Bucket:", error.message);
      return false;
    }

    return true;
  } catch (err) {
    console.error("❌ Falha na geração do embedding ou conexão:", err instanceof Error ? err.message : String(err));
    return false;
  }
}

/**
  Remove um documento do banco vetorial do Supabase com base na chave (key).
  @param key - Chave única do vetor
 */
export async function deleteRagDocument(key: string): Promise<boolean> {
  try {
    const index = getVectorIndex(VECTOR_BUCKET, RAG_INDEX);

    const { error } = await index.deleteVectors({ keys: [key] });

    if (error) {
      console.error("❌ Erro ao deletar documento no Supabase Vector Bucket:", error.message);
      return false;
    }

    return true;
  } catch (err) {
    console.error("❌ Falha na conexão ao tentar deletar o documento:", err instanceof Error ? err.message : String(err));
    return false;
  }
}
