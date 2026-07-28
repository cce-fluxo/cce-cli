import { GoogleGenerativeAI, GenerativeModel } from "@google/generative-ai";
import { loadConfig } from "../config/config.js";

/**
 * Obtém a API Key do Gemini a partir de variável de ambiente ou arquivo de configuração.
 * @returns A API Key configurada
 * @throws Encerra o processo se a API Key não for encontrada
 */
function getApiKey(): string {
  const config = loadConfig();
  const apiKey =
    config["api-key"] ||
    config["apiKey"] ||
    config["api_key"] ||
    process.env.GEMINI_API_KEY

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
 * @returns O nome do modelo configurado ou o padrão "gemini-2.0-flash"
 */
function getModelName(): string {
  const config = loadConfig();
  const rawModel = config["model"] || process.env.GEMINI_MODEL || "gemini-2.0-flash";

  if (!rawModel || rawModel.includes("3.6") || rawModel.includes("2.5") || rawModel.includes("1.5")) {
    return "gemini-2.0-flash";
  }
  return rawModel;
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
