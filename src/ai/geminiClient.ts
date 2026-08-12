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
    process.env.GEMINI_API_KEY ||
    process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    console.error("❌ API Key não encontrada.");
    console.error("Use uma das opções:");
    console.error("1) export GEMINI_API_KEY=sua_chave");
    console.error("2) export OPENROUTER_API_KEY=sua_chave");
    console.error("3) cce config set api-key SUA_CHAVE");
    process.exit(1);
  }

  return apiKey;
}

/**
 * Obtém o nome do modelo a partir de variável de ambiente ou arquivo de configuração.
 * @returns O nome do modelo configurado ou o padrão "gemini-1.5-flash"
 */
function getModelName(): string {
  const config = loadConfig();
  const rawModel = config["model"] || process.env.GEMINI_MODEL || "gemini-1.5-flash";

  if (!rawModel || (rawModel.includes("3.6") || rawModel.includes("2.5")) && !rawModel.includes("/")) {
    return "gemini-1.5-flash";
  }
  return rawModel;
}

/**
 * Obtém uma instância do modelo Gemini.
 * @returns Instância do modelo generativo do Gemini
 */
export function getModel(options?: { modelName?: string; jsonMode?: boolean }): GenerativeModel {
  const apiKey = getApiKey();
  const modelName = options?.modelName || getModelName();
  const genAI = new GoogleGenerativeAI(apiKey);

  return genAI.getGenerativeModel({
    model: modelName,
    ...(options?.jsonMode ? { generationConfig: { responseMimeType: "application/json" } } : {})
  });
}

/**
 * Executa uma chamada generateContent no Gemini com suporte a retry automático e fallback de modelo.
 * Se o modelo primário tiver cota 0 no Free Tier (ex: gemini-2.0-flash), tenta automaticamente o gemini-1.5-flash.
 */
export async function generateContentWithRetry(
  prompt: string,
  options?: { jsonMode?: boolean },
  maxRetries = 2
) {
  const primaryModel = getModelName();
  const fallbackModel = primaryModel.includes("2.0") && !primaryModel.includes("/") ? "gemini-1.5-flash" : "gemini-2.0-flash";
  
  // Tenta primeiro o modelo principal configurado e, se falhar por cota/limite, tenta o fallback
  // Não usa fallback se for um modelo customizado via OpenRouter (com barra no nome)
  const modelsToTry = primaryModel.includes("/") ? [primaryModel] : [primaryModel, fallbackModel];
  let lastError: any;
  const apiKey = getApiKey();

  for (const targetModel of modelsToTry) {
    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        // Se a API key for do OpenRouter ou o modelo incluir '/', usamos OpenRouter nativamente via fetch
        if (targetModel.includes("/") || apiKey.startsWith("sk-or-")) {
          const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${apiKey}`,
              "Content-Type": "application/json",
              "HTTP-Referer": "https://github.com/cce-fluxo/cce-cli",
              "X-Title": "CCE CLI"
            },
            body: JSON.stringify({
              model: targetModel,
              messages: [{ role: "user", content: prompt }],
              response_format: options?.jsonMode ? { type: "json_object" } : undefined
            })
          });

          const data = await response.json() as any;
          if (!response.ok) {
            throw new Error(data.error?.message || JSON.stringify(data));
          }

          return {
            response: {
              text: () => data.choices[0].message.content
            }
          } as any;
        }

        const model = getModel({ modelName: targetModel, jsonMode: options?.jsonMode });
        const result = await model.generateContent(prompt);
        return result;
      } catch (err: any) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);

        // Se for erro de cota zerada no modelo (limit: 0) ou erro de modelo não suportado/404, avança para o fallback
        if (msg.includes("limit: 0") || msg.includes("Quota exceeded for metric") || msg.includes("404")) {
          break; // Sai do loop deste modelo e tenta o próximo modelo (fallback)
        }

        // Se for Rate Limit temporário (429), tenta aguardar alguns segundos
        if ((msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) && attempt < maxRetries - 1) {
          const retryMatch = msg.match(/retry in ([0-9.]+)s/i);
          const waitSecs = retryMatch ? Math.min(parseFloat(retryMatch[1]), 5) : 2;
          await new Promise((resolve) => setTimeout(resolve, waitSecs * 1000));
          continue;
        }

        throw err;
      }
    }
  }

  throw lastError;
}

/**
 * Formata os erros da API do Gemini de forma precisa, diferenciando Rate Limits (429),
 * Cota Excedida e Chaves Inválidas, garantindo que o detalhe real da API seja exibido.
 */
export function handleGeminiError(error: unknown, defaultMessage: string): Error {
  const msg = error instanceof Error ? error.message : String(error);
  const lowerMsg = msg.toLowerCase();

  // Verifica se o modelo específico tem cota 0 no plano do usuário
  if (msg.includes("limit: 0")) {
    return new Error(
      `O modelo selecionado não possui cota disponível (limit: 0) para sua API Key no plano atual.\n` +
      `💡 Experimente trocar o modelo configurado executando:\n` +
      `   cce config set model gemini-1.5-flash\n` +
      `🔍 Detalhe original do erro: ${msg}`
    );
  }

  // Verifica se é erro de limite de requisições por minuto (RPM / Rate limit)
  if (lowerMsg.includes("rate limit") || lowerMsg.includes("requests per minute") || (msg.includes("429") && !lowerMsg.includes("quota"))) {
    return new Error(
      `Limite de requisições por minuto (Rate Limit 429) do Gemini atingido.\n` +
      `⏱️ Por favor, aguarde alguns segundos e tente novamente.\n` +
      `🔍 Detalhe original do erro: ${msg}`
    );
  }

  // Verifica cota zerada/excedida
  if (msg.includes("429") || lowerMsg.includes("quota") || msg.includes("RESOURCE_EXHAUSTED")) {
    return new Error(
      `Cota da API Key do Gemini excedida ou limite diário atingido.\n` +
      `💡 Para utilizar sua própria API Key do Gemini, execute:\n` +
      `   cce config set api-key SUA_CHAVE_AQUI\n` +
      `   ou: export GEMINI_API_KEY="SUA_CHAVE_AQUI"\n` +
      `🔍 Detalhe original do erro: ${msg}`
    );
  }

  // Chave inválida
  if (msg.includes("API_KEY_INVALID") || lowerMsg.includes("api key not valid")) {
    return new Error(
      `API Key do Gemini inválida.\n` +
      `💡 Configure uma nova API Key executando:\n` +
      `   cce config set api-key SUA_CHAVE_AQUI\n` +
      `🔍 Detalhe original do erro: ${msg}`
    );
  }

  return new Error(`${defaultMessage}: ${msg}`);
}

