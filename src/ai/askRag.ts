import { getModel } from "./geminiClient.js";
import { getFormattedRagContext, searchCceKnowledge } from "./ragService.js";

export interface AskRagResult {
  question: string;
  answer: string;
  sources: Array<{ title: string; level: number; similarity: number }>;
}

/**
 * Consulta a base de conhecimento vetorial da CCE e responde à pergunta utilizando Gemini.
 * @param question - Pergunta do desenvolvedor
 * @returns Resposta fundamentada com as fontes consultadas
 */
export async function askCceKnowledge(question: string): Promise<AskRagResult> {
  if (!question || question.trim().length === 0) {
    throw new Error("Pergunta vazia fornecida.");
  }

  // 1. Busca os trechos mais relevantes na base de conhecimento vetorial da CCE
  const chunks = await searchCceKnowledge(question, 4);
  const ragContext = await getFormattedRagContext(question, 4);

  // 2. Monta o prompt para o Gemini
  const prompt = `
Você é o Assistente Especialista de Engenharia de Software da CCE (Computação, Controle e Eletrônica).
Sua missão é responder à pergunta do desenvolvedor com base rigorosa nas DIRETRIZES TÉCNICAS E PADRÕES OFICIAIS DA CCE.

${ragContext}

=== PERGUNTA DO DESENVOLVEDOR ===
${question}

INSTRUÇÕES DE RESPOSTA:
1. Responda em tom profissional, claro e direto.
2. Fundamente suas explicações nas regras oficiais apresentadas no contexto (ex: TypeScript strict, padrões NestJS/Next.js, diretrizes de segurança).
3. Se o contexto não contiver a resposta completa sobre algum aspecto da pergunta, alerte explicitamente o usuário sobre a ausência da informação oficial.

=== RESPOSTA ===
`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    const answer = response.text();

    return {
      question,
      answer,
      sources: chunks.map((c) => ({
        title: c.title,
        level: c.level,
        similarity: c.similarity,
      })),
    };
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("429") || msg.includes("Quota exceeded")) {
      throw new Error(
        `Cota da API Key do Gemini excedida.\n` +
        `💡 Para utilizar sua própria API Key do Gemini, execute:\n` +
        `   cce config set api-key SUA_CHAVE_AQUI\n` +
        `   ou: export GEMINI_API_KEY="SUA_CHAVE_AQUI"`
      );
    }
    throw new Error(`Erro ao consultar RAG CCE com Gemini: ${msg}`);
  }
}
