import { getModel } from "./geminiClient.js";

export interface ReviewResult {
  summary: string;
  issues: string[];
  suggestions: string[];
  severity: "low" | "medium" | "high";
}

/**
 * Analisa um diff Git usando IA e retorna uma revisão estruturada.
 * @param diff - String contendo o diff Git a ser analisado
 * @returns Promise com o resultado da análise estruturado
 * @throws Error se o diff estiver vazio
 */
export async function reviewCode(diff: string): Promise<ReviewResult> {
  if (!diff || diff.trim().length === 0) {
    throw new Error("Diff vazio fornecido");
  }

  const prompt = `
Você é um arquiteto de software sênior especializado em TypeScript/JavaScript.

Analise o diff Git abaixo e forneça uma revisão estruturada.

ANALISE:
1. Problemas de arquitetura e design patterns
2. Code smells e complexidade ciclomática
3. Possíveis bugs e race conditions
4. Violações de SOLID/Clean Code
5. Performance e segurança
6. Inconsistências de estilo

FORMATO DA RESPOSTA (JSON):
{
  "summary": "Resumo geral em 2-3 frases",
  "issues": ["Lista de problemas encontrados"],
  "suggestions": ["Lista de sugestões de melhoria"],
  "severity": "low|medium|high"
}

DIFF:
\`\`\`diff
${diff}
\`\`\`

Responda APENAS com o JSON válido, sem marcadores de código.
`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    let text = response.text();

    // Remove marcadores markdown se existirem
    text = text.replace(/```json\n?/g, "").replace(/```\n?$/g, "").trim();

    // Tenta parsear como JSON
    try {
      const parsed = JSON.parse(text) as ReviewResult;
      return parsed;
    } catch {
      // Fallback: retorna texto bruto se não for JSON válido
      return {
        summary: text,
        issues: [],
        suggestions: [],
        severity: "low"
      };
    }
  } catch (error) {
    throw new Error(`Erro ao revisar código: ${error instanceof Error ? error.message : String(error)}`);
  }
}