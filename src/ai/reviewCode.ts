import { getModel } from "./geminiClient.js";
import { getFormattedRagContext } from "./ragService.js";

export interface ReviewResult {
  summary: string;
  issues: string[];
  suggestions: string[];
  severity: "low" | "medium" | "high";
}

/**
 * Realiza uma pré-análise do código para descobrir o domínio e gerar uma query para o RAG.
 */
async function generatePreAnalysis(code: string): Promise<{ searchQuery: string; detailedContext: string }> {
  const prompt = `
Analise o trecho de código abaixo e determine o seu domínio e propósito principal.
Seu objetivo é gerar:
1. Uma string curta e concisa de "searchQuery" que será usada em um banco de dados vetorial para buscar diretrizes técnicas. Foque nas tecnologias identificadas (ex: "React hooks state", "Express JWT auth", "SQL queries").
2. Um "detailedContext" descrevendo o que o código faz, para auxiliar a IA final na revisão.

FORMATO DA RESPOSTA (JSON APENAS):
{
  "searchQuery": "sua query curta",
  "detailedContext": "resumo do que o código faz"
}

CÓDIGO:
\`\`\`
${code.substring(0, 3000)}
\`\`\`
`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    let text = response.text().replace(/```json\n?/g, "").replace(/```\n?$/g, "").trim();
    return JSON.parse(text);
  } catch (err) {
    // Fallback genérico caso falhe
    return {
      searchQuery: "convenções de código, naming, typescript strict, arquitetura e segurança da CCE",
      detailedContext: "Código não pôde ser pré-analisado detalhadamente."
    };
  }
}

/**
 * Analisa um diff Git usando IA enriquecida com a base de conhecimento RAG da CCE.
 * @param diff - String contendo o diff Git a ser analisado
 * @param onProgress - Callback opcional para atualizar o status no terminal
 * @returns Promise com o resultado da análise estruturado
 */
export async function reviewCode(diff: string, onProgress?: (msg: string) => void): Promise<ReviewResult> {
  if (!diff || diff.trim().length === 0) {
    throw new Error("Diff vazio fornecido");
  }

  if (onProgress) onProgress("🧠 Pré-analisando o domínio do código...");
  const preAnalysis = await generatePreAnalysis(diff);

  if (onProgress) onProgress(`📚 Buscando diretrizes no RAG sobre: "${preAnalysis.searchQuery}"...`);
  // Busca até as 5 diretrizes mais relevantes que tenham pelo menos 45% de match (0.45)
  const ragContext = await getFormattedRagContext(preAnalysis.searchQuery, 5, 0.45);

  if (onProgress) onProgress("🤖 Executando Code Review final...");
  const prompt = `
Você é o Revisor Principal de Código e Arquiteto de Software da CCE (Computação, Controle e Eletrônica).
Seu objetivo é avaliar se o diff de código está em conformidade com as DIRETRIZES TÉCNICAS E PADRÕES OFICIAIS DA CCE.

CONTEXTO PRELIMINAR DO CÓDIGO (entendimento inicial):
${preAnalysis.detailedContext}

DIRETRIZES ENCONTRADAS NO RAG:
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

/**
 * Analisa um arquivo específico usando IA enriquecida com a base de conhecimento RAG da CCE.
 * @param fileName - Nome do arquivo a ser analisado
 * @param content - Conteúdo do arquivo
 * @param onProgress - Callback opcional para atualizar o status no terminal
 * @returns Promise com o resultado da análise estruturado
 */
export async function analyzeFileCode(fileName: string, content: string, onProgress?: (msg: string) => void): Promise<ReviewResult> {
  if (!content || content.trim().length === 0) {
    throw new Error("Conteúdo do arquivo vazio");
  }

  if (onProgress) onProgress("🧠 Pré-analisando o domínio do código do arquivo...");
  const preAnalysis = await generatePreAnalysis(content);

  if (onProgress) onProgress(`📚 Buscando diretrizes no RAG sobre: "${preAnalysis.searchQuery}"...`);
  // Busca até as 5 diretrizes mais relevantes que tenham pelo menos 45% de match (0.45)
  const ragContext = await getFormattedRagContext(preAnalysis.searchQuery, 5, 0.45);

  if (onProgress) onProgress("🤖 Executando Análise de Arquivo final...");
  const prompt = `
Você é o Revisor Principal de Código e Arquiteto de Software da CCE (Computação, Controle e Eletrônica).
Seu objetivo é avaliar se o código contido no arquivo está em conformidade com as DIRETRIZES TÉCNICAS E PADRÕES OFICIAIS DA CCE.

CONTEXTO PRELIMINAR DO CÓDIGO (entendimento inicial):
${preAnalysis.detailedContext}

DIRETRIZES ENCONTRADAS NO RAG:
${ragContext}

INSTRUÇÕES DE ANÁLISE PARA O ARQUIVO "${fileName}":
1. Avalie a conformidade com as diretrizes da CCE fornecidas acima (ex.: TypeScript strict, JWT, nomenclatura, simplicidade).
2. Identifique problemas de arquitetura, code smells e violações de SOLID/Clean Code.
3. Verifique bugs potenciais, race conditions e falhas de segurança.
4. Se o código violar um padrão obrigatório da CCE (ex.: desabilitar TypeScript strict, backend sem JWT, abstrações prematuras), marque a severidade como HIGH.

FORMATO DA RESPOSTA (JSON APENAS):
{
  "summary": "Resumo geral da análise em 2-3 frases destacando os pontos fortes e principais atenções",
  "issues": ["Lista de problemas ou descumprimentos de regras encontrados"],
  "suggestions": ["Lista de sugestões práticas de melhoria alinhadas aos padrões da CCE"],
  "severity": "low|medium|high"
}

ARQUIVO PARA REVISÃO:
\`\`\`
${content}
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
    throw new Error(`Erro ao analisar arquivo com RAG CCE: ${msg}`);
  }
}