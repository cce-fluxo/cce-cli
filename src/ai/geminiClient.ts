import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";
import { loadConfig } from "../config/config.js";

/**
 * Obtém a API Key do Gemini a partir de variável de ambiente ou arquivo de configuração.
 * @returns A API Key configurada
 * @throws Encerra o processo se a API Key não for encontrada
 */
function getApiKey(): string {
  const config = loadConfig();
  const apiKey = process.env.GEMINI_API_KEY || config["api-key"];

  if (!apiKey) {
    console.error("❌ API Key não encontrada.");
    console.error("Use uma das opções:");
    console.error("1) export GEMINI_API_KEY=sua_chave");
    console.error("2) cce config set api-key SUA_CHAVE");
    process.exit(1);
  }

  return apiKey;
}

/**
 * Obtém o nome do modelo Gemini a partir de variável de ambiente ou arquivo de configuração.
 * @returns O nome do modelo configurado ou o padrão "gemini-2.5-flash"
 */
function getModelName(): string {
  const config = loadConfig();
  return process.env.GEMINI_MODEL || config["model"] || "gemini-2.5-flash";
}

let modelInstance: GenerativeModel | null = null;

/**
 * Obtém uma instância do modelo Gemini (singleton).
 * A instância é criada apenas na primeira chamada e reutilizada nas próximas.
 * @returns Instância do modelo generativo do Gemini
 */
export function getModel(): GenerativeModel {
  if (!modelInstance) {
    const genAI = new GoogleGenerativeAI(getApiKey());
    modelInstance = genAI.getGenerativeModel({
      model: getModelName()
    });
  }
  return modelInstance;
}

/**
 * Obtém o nome do modelo de embedding a partir de variável de ambiente ou config.
 * @returns O nome do modelo ou o padrão "gemini-embedding-001"
 */
function getEmbeddingModelName(): string {
  const config = loadConfig();
  return process.env.GEMINI_EMBEDDING_MODEL || config["embedding-model"] || "gemini-embedding-001";
}

let embeddingModelInstance: GenerativeModel | null = null;

/**
 * Obtém uma instância do modelo de embedding do Gemini (singleton).
 * Usa a mesma API key da geração, mas um modelo diferente (gemini-embedding-001).
 * @returns Instância do modelo de embedding
 */
export function getEmbeddingModel(): GenerativeModel {
  if (!embeddingModelInstance) {
    const genAI = new GoogleGenerativeAI(getApiKey());
    embeddingModelInstance = genAI.getGenerativeModel({
      model: getEmbeddingModelName()
    });
  }
  return embeddingModelInstance;
}
