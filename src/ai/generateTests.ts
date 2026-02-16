import fs from "fs";
import path from "path";
import { getModel } from "./geminiClient.js";

/**
 * Detecta o padrão de testes do projeto (spec ou test).
 */
function detectTestPattern(): "spec" | "test" {
  if (fs.existsSync("nest-cli.json")) return "spec";

  if (fs.existsSync("package.json")) {
    try {
      const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      if (deps["@nestjs/core"] || deps["@nestjs/common"]) return "spec";
    } catch { /* ignora */ }
  }

  const findTestFiles = (dir: string, pattern: string): boolean => {
    if (!fs.existsSync(dir)) return false;
    try {
      const files = fs.readdirSync(dir, { withFileTypes: true });
      for (const file of files) {
        if (file.isDirectory() && !["node_modules", "dist", ".git"].includes(file.name)) {
          if (findTestFiles(path.join(dir, file.name), pattern)) return true;
        } else if (file.name.includes(pattern)) return true;
      }
    } catch { /* ignora */ }
    return false;
  };

  return findTestFiles("src", ".spec.ts") ? "spec" : "test";
}

/**
 * Lê o schema Prisma se existir
 */
function getPrismaSchema(): string | null {
  const schemaPath = path.join("prisma", "schema.prisma");
  return fs.existsSync(schemaPath) ? fs.readFileSync(schemaPath, "utf-8") : null;
}

/**
 * Detecta a versão major do Prisma para determinar o import correto.
 * - Prisma >= 6 com provider "prisma-client-js": import from '@prisma/client'
 * - Prisma >= 6 com custom output: import from caminho customizado
 * - Prisma < 6: import from '@prisma/client'
 */
function detectPrismaImportPath(): { importPath: string; version: number | null } {
  let version: number | null = null;

  // Detecta versão do Prisma
  if (fs.existsSync("package.json")) {
    try {
      const pkg = JSON.parse(fs.readFileSync("package.json", "utf-8"));
      const deps = { ...pkg.dependencies, ...pkg.devDependencies };
      const prismaVersion = deps["@prisma/client"] || deps["prisma"];
      if (prismaVersion) {
        const match = prismaVersion.match(/(\d+)\./);
        if (match) version = parseInt(match[1], 10);
      }
    } catch { /* ignora */ }
  }

  // Detecta output customizado no schema
  const schemaPath = path.join("prisma", "schema.prisma");
  if (fs.existsSync(schemaPath)) {
    const schema = fs.readFileSync(schemaPath, "utf-8");
    const outputMatch = schema.match(/output\s*=\s*"([^"]+)"/);
    if (outputMatch) {
      const customOutput = outputMatch[1];
      // Converte path relativo do schema para path de import
      // Ex: "../src/generated/prisma" -> "@/generated/prisma" ou caminho relativo
      if (customOutput.startsWith("../src/")) {
        return { importPath: customOutput.replace("../src/", "@/"), version };
      }
      return { importPath: customOutput, version };
    }
  }

  return { importPath: "@prisma/client", version };
}

/**
 * Busca um arquivo de teste existente no mesmo diretório para usar como referência de estilo.
 */
function findExistingTestFile(filePath: string, testPattern: string): string | null {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) return null;

  try {
    const files = fs.readdirSync(dir);
    const testFile = files.find(
      (f) => f.endsWith(`.${testPattern}.ts`) && f !== path.basename(filePath)
    );
    if (testFile) {
      const fullPath = path.join(dir, testFile);
      const content = fs.readFileSync(fullPath, "utf-8");
      // Limita a 200 linhas para não sobrecarregar o prompt
      const lines = content.split("\n").slice(0, 200);
      return lines.join("\n");
    }
  } catch { /* ignora */ }
  return null;
}

/**
 * Lê arquivos importados pelo código fonte para contexto adicional.
 * Retorna o conteúdo dos arquivos com informações de caminho para ajudar a IA.
 */
function getImportedFilesContext(filePath: string, code: string): string {
  const dir = path.dirname(filePath);
  const imports: string[] = [];

  // Regex para capturar imports relativos
  const importRegex = /from\s+['"](\.[^'"]+)['"]/g;
  let match;

  while ((match = importRegex.exec(code)) !== null) {
    const importPath = match[1];
    // Tenta resolver o caminho do arquivo
    const possibleExtensions = [".ts", ".tsx", "/index.ts"];
    for (const ext of possibleExtensions) {
      const fullPath = path.resolve(dir, importPath + ext);
      if (fs.existsSync(fullPath)) {
        try {
          const content = fs.readFileSync(fullPath, "utf-8");
          // Limita DTOs e interfaces a 100 linhas
          const lines = content.split("\n").slice(0, 100);
          // Inclui o import path original para referência
          imports.push(`// --- ${path.basename(fullPath)} (import: '${importPath}') ---\n${lines.join("\n")}`);
        } catch { /* ignora */ }
        break;
      }
    }
  }

  return imports.length > 0 ? imports.join("\n\n") : "";
}

export async function generateTestForFile(filePath: string) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Arquivo não encontrado: ${filePath}`);
  }

  const code = fs.readFileSync(filePath, "utf-8");
  const fileName = path.basename(filePath);
  const fileDir = path.dirname(filePath);
  const testPattern = detectTestPattern();
  const prismaSchema = getPrismaSchema();
  const prismaInfo = detectPrismaImportPath();
  const existingTestExample = findExistingTestFile(filePath, testPattern);
  const importedContext = getImportedFilesContext(filePath, code);

  // Calcula o caminho relativo para imports no arquivo de teste
  // O teste fica no mesmo diretório que o arquivo, então o import é "./<nome-sem-extensao>"
  const fileNameWithoutExt = fileName.replace(/\.ts$/, "");
  const importPathForTest = `./${fileNameWithoutExt}`;

  // Detecta o módulo/pasta para contexto
  const moduleName = path.basename(fileDir);

  const prompt = `
Você é engenheiro de testes sênior especializado em TypeScript, Jest e NestJS.

Gere testes Jest completos e bem estruturados para o arquivo ${fileName}.

═══════════════════════════════════════════════════════
INFORMAÇÕES DO ARQUIVO
═══════════════════════════════════════════════════════
- Nome do arquivo: ${fileName}
- Módulo/Pasta: ${moduleName}
- Import correto no teste: import { ... } from '${importPathForTest}';
- O arquivo de teste ficará no MESMO diretório que o arquivo fonte.

═══════════════════════════════════════════════════════
REGRAS CRÍTICAS DE IMPORTS
═══════════════════════════════════════════════════════

1. IMPORT DO ARQUIVO SENDO TESTADO:
   - SEMPRE use: import { NomeDoService } from '${importPathForTest}';
   - NUNCA use caminhos absolutos ou @/ para o arquivo sendo testado.

2. IMPORTS DE OUTROS ARQUIVOS DO PROJETO:
   - Para arquivos no mesmo diretório: import { X } from './arquivo';
   - Para arquivos em diretórios acima: import { X } from '../outro-modulo/arquivo';
   - Para DTOs: import { CreateXDto } from './dto/create-x.dto';

3. IMPORTS DE BIBLIOTECAS:
   - NestJS Testing: import { Test, TestingModule } from '@nestjs/testing';
   - Jest globals: describe, it, expect, jest são globais, NÃO importe.
   - Exceptions: import { BadRequestException, NotFoundException } from '@nestjs/common';

═══════════════════════════════════════════════════════
REGRAS CRÍTICAS DE PRISMA (SEGUIR OBRIGATORIAMENTE)
═══════════════════════════════════════════════════════

VERSÃO DO PRISMA DETECTADA: ${prismaInfo.version ?? "desconhecida"}
IMPORT PATH CORRETO: "${prismaInfo.importPath}"

- SEMPRE importe tipos e enums do Prisma usando: import { Tipo, Enum } from '${prismaInfo.importPath}';
- NUNCA use '../generated/prisma/client' a menos que o schema defina explicitamente esse output.
- NUNCA use string literals ('ATIVA', 'PENDENTE') quando existir um enum Prisma correspondente.
  Use o enum importado: StatusAssinatura.ATIVA, NivelEnsino.EM, TipoConteudo.VIDEO, etc.
- Para campos DateTime opcionais no Prisma, o tipo é Date | null, NUNCA boolean.
- O campo "concluido" com tipo DateTime? deve ser mockado como new Date() ou null, NUNCA true/false.

═══════════════════════════════════════════════════════
REGRAS DE MOCKING
═══════════════════════════════════════════════════════

1. MOCK DO PRISMA SERVICE:
   - Crie um objeto mock com TODOS os modelos e métodos usados no código.
   - Use jest.fn() para cada método.
   - Resete mocks no beforeEach com mockReset() (não mockClear).
   - Exemplo:
     const prismaMock = {
       modelo: {
         findUnique: jest.fn(),
         findMany: jest.fn(),
         create: jest.fn(),
         update: jest.fn(),
         upsert: jest.fn(),
         delete: jest.fn(),
       },
     };

2. MOCK DE DATE:
   - Para Date.now(): jest.spyOn(Date, 'now').mockReturnValue(fixedTimestamp)
   - NUNCA faça jest.spyOn(global, 'Date') — isso quebra a construção de objetos Date internamente.
   - Se precisar controlar "new Date()", use:
     const fixedDate = new Date('2023-01-01T10:00:00Z');
     jest.spyOn(Date, 'now').mockReturnValue(fixedDate.getTime());
   - Sempre faça mockRestore() no afterEach.

3. TIPAGEM DOS MOCKS:
   - Mocks passados para mockResolvedValue DEVEM ter TODOS os campos obrigatórios do tipo Prisma.
   - NUNCA use Partial<T> como argumento de mockResolvedValue — o tipo deve ser completo.
   - Se o mock inclui relações, type-o como interseção: Modelo & { relacao: TipoRelacao }
   - Para mocks de findMany que retornam subsets, inclua todos os campos mesmo assim.

4. MOCKS ENCADEADOS:
   - Use mockResolvedValueOnce para chamadas sequenciais.
   - Documente com comentários qual chamada cada mock representa.
   - Exemplo:
     jest.spyOn(prisma.progresso, 'findMany')
       .mockResolvedValueOnce([...]) // Dia 1 - tem progresso
       .mockResolvedValueOnce([...]) // Dia 2 - tem progresso  
       .mockResolvedValueOnce([]);   // Dia 3 - sem progresso (quebra ofensiva)

5. MOCK DE MÉTODOS DO PRÓPRIO SERVICE:
   - Use jest.spyOn(service, 'metodo') ao invés de substituir diretamente.
   - Faça mockRestore() no afterEach.

═══════════════════════════════════════════════════════
ESTRUTURA E ORGANIZAÇÃO
═══════════════════════════════════════════════════════

1. Use describe() para agrupar por método público do service.
2. Use it() com descrições claras em inglês: "should return X when Y".
3. Use beforeEach para:
   - Criar o módulo de teste
   - Obter referências do service e mocks
   - Resetar mocks
4. Use afterEach para:
   - Restaurar spies (jest.restoreAllMocks() ou spy.mockRestore())
5. Para dados de mock reutilizáveis, crie factory functions:
   const createMockAluno = (overrides = {}) => ({
     id: 1, nome: 'Test', ...overrides
   });

═══════════════════════════════════════════════════════
CÁLCULOS E EDGE CASES
═══════════════════════════════════════════════════════

1. CÁLCULOS:
   - Calcule valores esperados manualmente e documente com comentários.
   - Para percentuais: Math.round((parte / total) * 100)
   - Para médias: soma / quantidade
   - Use toBeCloseTo() para floats, toEqual() para inteiros.

2. DIVISÃO POR ZERO:
   - Sempre teste o caso onde o divisor é 0.
   - O resultado esperado deve ser 0, NÃO NaN ou Infinity.

3. EDGE CASES OBRIGATÓRIOS:
   - Entidade não encontrada → deve lançar exceção (BadRequestException, NotFoundException)
   - Arrays vazios → deve retornar valores padrão (0, [], etc.)
   - Campos null/undefined → deve usar valores default
   - Strings vazias
   - Primeiro e último elemento de listas

4. FORMATAÇÃO DE DURAÇÃO:
   - 0 min → '' (string vazia)
   - 30 min → '30min'
   - 60 min → '1h'
   - 90 min → '1h 30min'
   - Verifique estes 4 casos sempre que houver formatação de tempo.

═══════════════════════════════════════════════════════
COBERTURA MÍNIMA
═══════════════════════════════════════════════════════

Para cada método público, inclua no mínimo:
- ✅ Caso de sucesso com dados completos (happy path)
- ✅ Caso de erro: entidade não encontrada
- ✅ Caso de erro: validação de negócio
- ✅ Edge case: arrays/listas vazias
- ✅ Edge case: divisão por zero (se aplicável)
- ✅ Edge case: valores null/default (se aplicável)
- Meta: >= 80% de cobertura

${prismaSchema ? `
═══════════════════════════════════════════════════════
SCHEMA PRISMA DO PROJETO
═══════════════════════════════════════════════════════
\`\`\`prisma
${prismaSchema}
\`\`\`

Use este schema para:
- Identificar campos obrigatórios vs opcionais (? indica opcional)
- Usar os enums corretos (enum StatusAssinatura { ATIVA PENDENTE EXPIRADA })
- Entender relações entre modelos (@relation)
- Respeitar tipos: DateTime → Date, Boolean → boolean, Int → number
- Campos com @default não precisam ser fornecidos no create, mas SIM nos mocks de retorno
` : ''}

${existingTestExample ? `
═══════════════════════════════════════════════════════
EXEMPLO DE TESTE EXISTENTE NO PROJETO (SIGA O MESMO ESTILO)
═══════════════════════════════════════════════════════
\`\`\`typescript
${existingTestExample}
\`\`\`
` : ''}

${importedContext ? `
═══════════════════════════════════════════════════════
CONTEXTO: ARQUIVOS IMPORTADOS (DTOs, interfaces, etc.)
═══════════════════════════════════════════════════════
${importedContext}
` : ''}

═══════════════════════════════════════════════════════
CÓDIGO A TESTAR
═══════════════════════════════════════════════════════
\`\`\`typescript
${code}
\`\`\`

FORMATO DA RESPOSTA:
- Responda APENAS com o código TypeScript puro.
- NÃO inclua \`\`\`typescript, \`\`\` ou qualquer marcador markdown.
- Inclua todos os imports necessários.
- Use caminhos relativos corretos (../ para subir níveis).
`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    let text = response.text();

    // Remove blocos de código markdown se existirem
    text = text.replace(/```(?:typescript|ts)?\n?/g, "").replace(/```\n?$/g, "").trim();

    const testPath = filePath.replace(/\.ts$/, `.${testPattern}.ts`);

    if (fs.existsSync(testPath)) {
      console.warn(`⚠️  Arquivo ${testPath} já existe e será sobrescrito`);
    }

    fs.writeFileSync(testPath, text);

    return testPath;
  } catch (error) {
    throw new Error(`Erro ao gerar testes: ${error instanceof Error ? error.message : String(error)}`);
  }
}