import { getModel } from "./geminiClient.js";
import { getFormattedRagContext } from "./ragService.js";

export interface ReviewResult {
  summary: string;
  issues: string[];
  suggestions: string[];
  severity: "low" | "medium" | "high";
}

/**
 * Analisa um diff Git usando IA enriquecida com a base de conhecimento RAG da CCE.
 * @param diff - String contendo o diff Git a ser analisado
 * @returns Promise com o resultado da análise estruturado
 */
export async function reviewCode(diff: string): Promise<ReviewResult> {
  if (!diff || diff.trim().length === 0) {
    throw new Error("Diff vazio fornecido");
  }

  // Busca as diretrizes técnicas oficiais da CCE no banco vetorial Supabase
  const ragContext = await getFormattedRagContext(
    "convenções de código, naming, typescript strict, arquitetura e segurança da CCE",
    4
  );

  const prompt = `
Você é o Revisor Principal de Código e Arquiteto de Software da CCE (Computação, Controle e Eletrônica).
Seu objetivo é avaliar se o diff de código está em conformidade com as DIRETRIZES TÉCNICAS E PADRÕES OFICIAIS DA CCE.

${ragContext}

INSTRUÇÕES DE ANÁLISE:
1. Avalie a conformidade com as diretrizes da CCE fornecidas acima (ex.: TypeScript strict, JWT, nomenclatura, simplicidade).
2. Identifique problemas de arquitetura, code smells e violações de SOLID/Clean Code.
3. Verifique bugs potenciais, race conditions e falhas de segurança.
4. Se o código violar um padrão obrigatório da CCE (ex.: desabilitar TypeScript strict, backend sem JWT, abstrações prematuras), marque a severidade como HIGH.

FORMATO DA RESPOSTA (JSON APENAS):
{
  "summary": "Resumo geral da revisão em 2-3 frases destacando os pontos fortes e principais atenções",
  "issues": ["Lista de problemas ou descumprimentos de regras encontrados"],
  "suggestions": ["Lista de sugestões práticas de melhoria alinhadas aos padrões da CCE"],
  "severity": "low|medium|high"
}

DIFF PARA REVISÃO:
\`\`\`diff
${diff}
\`\`\`

Responda APENAS com o JSON válido, sem marcadores de código adicionais.
`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    let text = response.text();

    // Remove marcadores markdown se existirem
    text = text.replace(/```json\n?/g, "").replace(/```\n?$/g, "").trim();

    try {
      const parsed = JSON.parse(text) as ReviewResult;
      return parsed;
    } catch {
      return {
        summary: text,
        issues: [],
        suggestions: [],
        severity: "low"
      };
    }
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
    throw new Error(`Erro ao revisar código com RAG CCE: ${msg}`);
  }
}