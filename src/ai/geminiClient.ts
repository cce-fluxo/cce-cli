import { GoogleGenerativeAI } from "@google/generative-ai";
import { loadConfig } from "../config/config.js";

const config = loadConfig();

const apiKey =
  process.env.GEMINI_API_KEY ||
  config["api-key"];

if (!apiKey) {
  console.error("❌ API Key não encontrada.");
  console.error("Use uma das opções:");
  console.error("1) export GEMINI_API_KEY=sua_chave");
  console.error("2) cce config set api-key SUA_CHAVE");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(apiKey);

export const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash"
});