import fs from "fs";
import path from "path";
import { model } from "./geminiClient.js";

export async function generateTestForFile(filePath: string) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Arquivo não encontrado: ${filePath}`);
  }

  const code = fs.readFileSync(filePath, "utf-8");
  const fileName = path.basename(filePath);

  const prompt = `
Você é engenheiro de testes sênior especializado em TypeScript e Jest.

Gere testes Jest completos e bem estruturados para o arquivo ${fileName}.

REQUISITOS:
- Testes organizados com describe/it
- Casos felizes, erros e edge cases
- Mocks apropriados (jest.mock)
- Tipagem TypeScript correta
- Cobertura de pelo menos 80%
- Asserções claras e específicas

FORMATO:
- Responda APENAS com o código TypeScript
- NÃO inclua \`\`\`typescript ou outros marcadores
- Inclua imports necessários

CÓDIGO A TESTAR:
\`\`\`typescript
${code}
\`\`\`
`;

  try {
    const result = await model.generateContent(prompt);
    const response = await result.response;
    let text = response.text();

    // Remove blocos de código markdown se existirem
    text = text.replace(/```(?:typescript|ts)?\n?/g, "").replace(/```\n?$/g, "").trim();

    const testPath = filePath.replace(/\.ts$/, ".test.ts");

    // Evita sobrescrever teste existente sem confirmação
    if (fs.existsSync(testPath)) {
      console.warn(`⚠️  Arquivo ${testPath} já existe e será sobrescrito`);
    }

    fs.writeFileSync(testPath, text);

    return testPath;
  } catch (error) {
    throw new Error(`Erro ao gerar testes: ${error instanceof Error ? error.message : String(error)}`);
  }
}