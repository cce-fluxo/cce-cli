import { GoogleGenerativeAI } from "@google/generative-ai";
import { loadConfig } from "../config/config.js";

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

const genAI = new GoogleGenerativeAI(getApiKey());

export const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash", // ou "gemini-2.5-pro" para uma versão mais avançada
});