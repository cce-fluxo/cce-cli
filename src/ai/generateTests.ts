import fs from "fs";
import path from "path";
import { getModel } from "./geminiClient.js";
import { getFormattedRagContext } from "./ragService.js";

// ═══════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════

interface ProjectContext {
  framework: "nestjs" | "nextjs" | "expo" | "generic";
  testPattern: "spec" | "test";
  testRunner: "jest" | "vitest" | "unknown";
  language: "typescript" | "javascript";
  prisma: PrismaContext | null;
  packageJson: Record<string, unknown> | null;
  tsConfig: Record<string, unknown> | null;
  projectStructure: string;
  existingTestExample: string | null;
  importedFilesContext: string;
  fileType: FileType;
  pathAliases: Record<string, string>;
}

interface PrismaContext {
  schema: string;
  version: number | null;
  importPath: string;
  models: string[];
  enums: string[];
}

type FileType =
  | "service"
  | "controller"
  | "resolver"
  | "guard"
  | "middleware"
  | "pipe"
  | "interceptor"
  | "gateway"
  | "module"
  | "dto"
  | "entity"
  | "repository"
  | "util"
  | "hook"
  | "component"
  | "page"
  | "api-route"
  | "screen"
  | "store"
  | "context"
  | "unknown";

// ═══════════════════════════════════════════════════════
// DETECTION FUNCTIONS
// ═══════════════════════════════════════════════════════

function readJsonFile(filePath: string): Record<string, unknown> | null {
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    return null;
  }
}

function detectFramework(): "nestjs" | "nextjs" | "expo" | "generic" {
  const pkg = readJsonFile("package.json");
  if (!pkg) return "generic";

  const deps = {
    ...(pkg.dependencies as Record<string, string> || {}),
    ...(pkg.devDependencies as Record<string, string> || {}),
  };

  if (deps["@nestjs/core"] || deps["@nestjs/common"] || fs.existsSync("nest-cli.json")) {
    return "nestjs";
  }
  if (deps["expo"] || deps["expo-router"] || fs.existsSync("app.json")) {
    return "expo";
  }
  if (deps["next"] || fs.existsSync("next.config.js") || fs.existsSync("next.config.mjs") || fs.existsSync("next.config.ts")) {
    return "nextjs";
  }
  return "generic";
}

function detectTestRunner(): "jest" | "vitest" | "unknown" {
  const pkg = readJsonFile("package.json");
  if (!pkg) return "unknown";

  const deps = {
    ...(pkg.dependencies as Record<string, string> || {}),
    ...(pkg.devDependencies as Record<string, string> || {}),
  };

  if (deps["vitest"] || fs.existsSync("vitest.config.ts") || fs.existsSync("vitest.config.js")) {
    return "vitest";
  }
  if (deps["jest"] || deps["@jest/core"] || fs.existsSync("jest.config.ts") || fs.existsSync("jest.config.js")) {
    return "jest";
  }
  // NestJS default
  if (deps["@nestjs/testing"]) return "jest";
  return "unknown";
}

function detectTestPattern(): "spec" | "test" {
  if (fs.existsSync("nest-cli.json")) return "spec";

  const pkg = readJsonFile("package.json");
  if (pkg) {
    const deps = {
      ...(pkg.dependencies as Record<string, string> || {}),
      ...(pkg.devDependencies as Record<string, string> || {}),
    };
    if (deps["@nestjs/core"] || deps["@nestjs/common"]) return "spec";
  }

  const findTestFiles = (dir: string, pattern: string): boolean => {
    if (!fs.existsSync(dir)) return false;
    try {
      const files = fs.readdirSync(dir, { withFileTypes: true });
      for (const file of files) {
        if (file.isDirectory() && !["node_modules", "dist", ".git", ".next", ".expo"].includes(file.name)) {
          if (findTestFiles(path.join(dir, file.name), pattern)) return true;
        } else if (file.name.includes(pattern)) return true;
      }
    } catch { /* ignora */ }
    return false;
  };

  if (findTestFiles("src", ".spec.ts") || findTestFiles("src", ".spec.tsx")) return "spec";
  if (findTestFiles("__tests__", ".test.ts") || findTestFiles("__tests__", ".test.tsx")) return "test";
  return findTestFiles("src", ".spec.ts") ? "spec" : "test";
}

function detectFileType(filePath: string, code: string): FileType {
  const fileName = path.basename(filePath).toLowerCase();
  const dirName = path.basename(path.dirname(filePath)).toLowerCase();

  // NestJS patterns
  if (fileName.includes(".service.")) return "service";
  if (fileName.includes(".controller.")) return "controller";
  if (fileName.includes(".resolver.")) return "resolver";
  if (fileName.includes(".guard.")) return "guard";
  if (fileName.includes(".middleware.")) return "middleware";
  if (fileName.includes(".pipe.")) return "pipe";
  if (fileName.includes(".interceptor.")) return "interceptor";
  if (fileName.includes(".gateway.")) return "gateway";
  if (fileName.includes(".module.")) return "module";
  if (fileName.includes(".dto.") || fileName.includes(".dto")) return "dto";
  if (fileName.includes(".entity.")) return "entity";
  if (fileName.includes(".repository.")) return "repository";

  // React/Next/Expo patterns
  if (code.includes("use client") || code.includes("use server")) return "page";
  if (/^use[A-Z]/.test(path.basename(filePath).replace(/\.(ts|tsx)$/, ""))) return "hook";
  if (dirName === "hooks" || dirName === "hook") return "hook";
  if (dirName === "pages" || dirName === "app") return "page";
  if (dirName === "api" && (fileName.includes("route.") || fileName.includes("[") )) return "api-route";
  if (dirName === "screens" || dirName === "screen") return "screen";
  if (dirName === "store" || dirName === "stores" || code.includes("zustand") || code.includes("createSlice")) return "store";
  if (dirName === "context" || dirName === "contexts" || code.includes("createContext")) return "context";
  if (dirName === "components" || dirName === "component") return "component";

  // Content-based detection
  if (code.includes("@Injectable()")) return "service";
  if (code.includes("@Controller(")) return "controller";
  if (code.includes("@Resolver(")) return "resolver";
  if (code.includes("@Module(")) return "module";
  if (code.includes("export default function") && (code.includes("return (") || code.includes("return <"))) return "component";

  if (fileName.includes(".util.") || fileName.includes(".helper.") || dirName === "utils" || dirName === "helpers") return "util";

  return "unknown";
}

function detectPathAliases(): Record<string, string> {
  const aliases: Record<string, string> = {};

  const tsConfig = readJsonFile("tsconfig.json") as Record<string, unknown> | null;
  if (tsConfig) {
    const compilerOptions = tsConfig.compilerOptions as Record<string, unknown> | undefined;
    if (compilerOptions?.paths) {
      const paths = compilerOptions.paths as Record<string, string[]>;
      for (const [alias, targets] of Object.entries(paths)) {
        if (targets.length > 0) {
          // Remove trailing /* from alias and target
          const cleanAlias = alias.replace(/\/\*$/, "");
          const cleanTarget = targets[0].replace(/\/\*$/, "");
          aliases[cleanAlias] = cleanTarget;
        }
      }
    }
  }

  return aliases;
}

// ═══════════════════════════════════════════════════════
// PRISMA CONTEXT
// ═══════════════════════════════════════════════════════

function getPrismaContext(): PrismaContext | null {
  const schemaPath = path.join("prisma", "schema.prisma");
  if (!fs.existsSync(schemaPath)) return null;

  const schema = fs.readFileSync(schemaPath, "utf-8");

  // Extract models
  const modelRegex = /model\s+(\w+)\s*\{/g;
  const models: string[] = [];
  let match;
  while ((match = modelRegex.exec(schema)) !== null) {
    models.push(match[1]);
  }

  // Extract enums
  const enumRegex = /enum\s+(\w+)\s*\{/g;
  const enums: string[] = [];
  while ((match = enumRegex.exec(schema)) !== null) {
    enums.push(match[1]);
  }

  // Detect version
  let version: number | null = null;
  const pkg = readJsonFile("package.json");
  if (pkg) {
    const deps = {
      ...(pkg.dependencies as Record<string, string> || {}),
      ...(pkg.devDependencies as Record<string, string> || {}),
    };
    const prismaVersion = deps["@prisma/client"] || deps["prisma"];
    if (prismaVersion) {
      const vMatch = prismaVersion.match(/(\d+)\./);
      if (vMatch) version = parseInt(vMatch[1], 10);
    }
  }

  // Detect import path
  let importPath = "@prisma/client";
  const outputMatch = schema.match(/output\s*=\s*"([^"]+)"/);
  if (outputMatch) {
    const customOutput = outputMatch[1];
    if (customOutput.startsWith("../src/")) {
      importPath = customOutput.replace("../src/", "@/");
    } else {
      importPath = customOutput;
    }
  }

  return { schema, version, importPath, models, enums };
}

// ═══════════════════════════════════════════════════════
// PROJECT STRUCTURE
// ═══════════════════════════════════════════════════════

function getProjectStructure(maxDepth: number = 4): string {
  const IGNORED = new Set([
    "node_modules", "dist", ".git", ".next", ".expo", ".turbo",
    "coverage", ".cache", ".nuxt", ".output", "android", "ios",
    "__pycache__", ".idea", ".vscode",
  ]);

  const IGNORED_FILES = new Set([
    ".DS_Store", "thumbs.db", ".env", ".env.local",
    "package-lock.json", "yarn.lock", "pnpm-lock.yaml",
  ]);

  const lines: string[] = [];

  function walk(dir: string, prefix: string, depth: number) {
    if (depth > maxDepth) {
      lines.push(`${prefix}...`);
      return;
    }

    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    // Sort: directories first, then files
    entries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    // Filter
    entries = entries.filter((e) => {
      if (IGNORED.has(e.name)) return false;
      if (IGNORED_FILES.has(e.name.toLowerCase())) return false;
      if (e.name.startsWith(".") && e.isDirectory()) return false;
      return true;
    });

    // Limit files per directory to avoid huge output
    const maxEntries = 30;
    const limited = entries.slice(0, maxEntries);
    const remaining = entries.length - maxEntries;

    for (let i = 0; i < limited.length; i++) {
      const entry = limited[i];
      const isLast = i === limited.length - 1 && remaining <= 0;
      const connector = isLast ? "└── " : "├── ";
      const extension = isLast ? "    " : "│   ";

      if (entry.isDirectory()) {
        lines.push(`${prefix}${connector}${entry.name}/`);
        walk(path.join(dir, entry.name), prefix + extension, depth + 1);
      } else {
        lines.push(`${prefix}${connector}${entry.name}`);
      }
    }

    if (remaining > 0) {
      lines.push(`${prefix}└── ... (${remaining} more files)`);
    }
  }

  // Find root directories to scan
  const rootDirs = ["src", "app", "lib", "components", "hooks", "utils", "services",
    "store", "stores", "context", "contexts", "screens", "pages", "api",
    "prisma", "test", "tests", "__tests__"];

  for (const dir of rootDirs) {
    if (fs.existsSync(dir)) {
      lines.push(`${dir}/`);
      walk(dir, "", 1);
    }
  }

  // Also include root config files
  const rootFiles = [
    "package.json", "tsconfig.json", "nest-cli.json", "next.config.js",
    "next.config.mjs", "next.config.ts", "app.json", "jest.config.ts",
    "jest.config.js", "vitest.config.ts", "vitest.config.js",
  ];

  const existingRootFiles = rootFiles.filter((f) => fs.existsSync(f));
  if (existingRootFiles.length > 0) {
    lines.push("");
    lines.push("Root config files:");
    existingRootFiles.forEach((f) => lines.push(`  ${f}`));
  }

  return lines.join("\n");
}

// ═══════════════════════════════════════════════════════
// IMPORTED FILES CONTEXT (DEEP)
// ═══════════════════════════════════════════════════════

function getImportedFilesContext(filePath: string, code: string, aliases: Record<string, string>): string {
  const dir = path.dirname(filePath);
  const imports: string[] = [];
  const visited = new Set<string>();

  const resolveImport = (importStr: string): string | null => {
    let resolvedBase: string;

    // Handle relative imports
    if (importStr.startsWith(".")) {
      resolvedBase = path.resolve(dir, importStr);
    } else {
      // Handle aliased imports
      for (const [alias, target] of Object.entries(aliases)) {
        if (importStr === alias || importStr.startsWith(alias + "/")) {
          const relativePart = importStr.slice(alias.length);
          resolvedBase = path.resolve(target + relativePart);
          break;
        }
      }
      // If not resolved by alias, skip (it's a node_module)
      if (!resolvedBase!) return null;
    }

    const extensions = [".ts", ".tsx", "/index.ts", "/index.tsx", ".js", ".jsx"];
    for (const ext of extensions) {
      const fullPath = resolvedBase + ext;
      if (fs.existsSync(fullPath)) return fullPath;
    }
    // Check if it's already a full path
    if (fs.existsSync(resolvedBase)) return resolvedBase;

    return null;
  };

  // Collect all imports (relative and aliased)
  const importRegex = /(?:import|from)\s+['"]([^'"]+)['"]/g;
  let match;

  while ((match = importRegex.exec(code)) !== null) {
    const importPath = match[1];
    // Skip node_modules imports (no relative path and no matching alias)
    const isRelative = importPath.startsWith(".");
    const isAliased = Object.keys(aliases).some(
      (a) => importPath === a || importPath.startsWith(a + "/")
    );

    if (!isRelative && !isAliased) continue;

    const resolved = resolveImport(importPath);
    if (resolved && !visited.has(resolved)) {
      visited.add(resolved);
      try {
        const content = fs.readFileSync(resolved, "utf-8");
        const lines = content.split("\n").slice(0, 150);
        const relativePath = path.relative(path.dirname(filePath), resolved).replace(/\\/g, "/");
        imports.push(
          `// ─── ${path.basename(resolved)} (import: '${importPath}', relativo: './${relativePath}') ───\n${lines.join("\n")}`
        );
      } catch { /* ignora */ }
    }
  }

  return imports.join("\n\n");
}

// ═══════════════════════════════════════════════════════
// FIND EXISTING TEST EXAMPLES
// ═══════════════════════════════════════════════════════

function findExistingTestFiles(filePath: string, testPattern: string): string | null {
  const dir = path.dirname(filePath);
  const examples: string[] = [];

  // Search in same directory
  const searchDir = (searchPath: string, maxFiles: number = 2) => {
    if (!fs.existsSync(searchPath)) return;
    try {
      const files = fs.readdirSync(searchPath);
      const testFiles = files.filter(
        (f) =>
          (f.endsWith(`.${testPattern}.ts`) || f.endsWith(`.${testPattern}.tsx`)) &&
          f !== path.basename(filePath)
      );

      for (const testFile of testFiles.slice(0, maxFiles)) {
        const fullPath = path.join(searchPath, testFile);
        const content = fs.readFileSync(fullPath, "utf-8");
        const lines = content.split("\n").slice(0, 250);
        examples.push(`// ─── ${testFile} ───\n${lines.join("\n")}`);
      }
    } catch { /* ignora */ }
  };

  // First, look in same directory
  searchDir(dir);

  // If no examples found, look in parent directory
  if (examples.length === 0) {
    searchDir(path.dirname(dir));
  }

  // If still none, do a broader search in src
  if (examples.length === 0) {
    const findAny = (searchDir: string): string | null => {
      if (!fs.existsSync(searchDir)) return null;
      try {
        const entries = fs.readdirSync(searchDir, { withFileTypes: true });
        for (const entry of entries) {
          if (entry.isDirectory() && !["node_modules", "dist", ".git"].includes(entry.name)) {
            const result = findAny(path.join(searchDir, entry.name));
            if (result) return result;
          } else if (
            entry.name.endsWith(`.${testPattern}.ts`) ||
            entry.name.endsWith(`.${testPattern}.tsx`)
          ) {
            const fullPath = path.join(searchDir, entry.name);
            const content = fs.readFileSync(fullPath, "utf-8");
            return `// ─── ${entry.name} (exemplo de outro módulo) ───\n${content.split("\n").slice(0, 250).join("\n")}`;
          }
        }
      } catch { /* ignora */ }
      return null;
    };

    const found = findAny("src");
    if (found) examples.push(found);
  }

  return examples.length > 0 ? examples.join("\n\n") : null;
}

// ═══════════════════════════════════════════════════════
// READ RELATED MODULE FILES (NestJS specific)
// ═══════════════════════════════════════════════════════

function getModuleContext(filePath: string): string {
  const dir = path.dirname(filePath);
  const parts: string[] = [];

  // Look for .module.ts in same or parent directory
  const findModule = (searchDir: string): string | null => {
    if (!fs.existsSync(searchDir)) return null;
    try {
      const files = fs.readdirSync(searchDir);
      const moduleFile = files.find((f) => f.endsWith(".module.ts"));
      if (moduleFile) {
        return fs.readFileSync(path.join(searchDir, moduleFile), "utf-8");
      }
    } catch { /* ignora */ }
    return null;
  };

  const moduleContent = findModule(dir) || findModule(path.dirname(dir));
  if (moduleContent) {
    parts.push(`// ─── Module File ───\n${moduleContent}`);
  }

  return parts.join("\n\n");
}

// ═══════════════════════════════════════════════════════
// GET JEST/VITEST CONFIG
// ═══════════════════════════════════════════════════════

function getTestConfig(): string | null {
  const configs = [
    "jest.config.ts", "jest.config.js", "jest.config.mjs",
    "vitest.config.ts", "vitest.config.js", "vitest.config.mjs",
  ];

  for (const config of configs) {
    if (fs.existsSync(config)) {
      try {
        const content = fs.readFileSync(config, "utf-8");
        return `// ─── ${config} ───\n${content}`;
      } catch { /* ignora */ }
    }
  }

  // Check package.json jest config
  const pkg = readJsonFile("package.json");
  if (pkg?.jest) {
    return `// ─── jest config from package.json ───\n${JSON.stringify(pkg.jest, null, 2)}`;
  }

  return null;
}

// ═══════════════════════════════════════════════════════
// COLLECT ALL CONTEXT
// ═══════════════════════════════════════════════════════

function collectProjectContext(filePath: string, code: string): ProjectContext {
  const aliases = detectPathAliases();

  return {
    framework: detectFramework(),
    testPattern: detectTestPattern(),
    testRunner: detectTestRunner(),
    language: filePath.endsWith(".tsx") || filePath.endsWith(".ts") ? "typescript" : "javascript",
    prisma: getPrismaContext(),
    packageJson: readJsonFile("package.json"),
    tsConfig: readJsonFile("tsconfig.json"),
    projectStructure: getProjectStructure(),
    existingTestExample: findExistingTestFiles(filePath, detectTestPattern()),
    importedFilesContext: getImportedFilesContext(filePath, code, aliases),
    fileType: detectFileType(filePath, code),
    pathAliases: aliases,
  };
}

// ═══════════════════════════════════════════════════════
// PROMPT BUILDERS
// ═══════════════════════════════════════════════════════

function buildNestJSPromptSection(ctx: ProjectContext, fileName: string, importPathForTest: string): string {
  return `
═══════════════════════════════════════════════════════
REGRAS NESTJS
═══════════════════════════════════════════════════════

TIPO DE ARQUIVO DETECTADO: ${ctx.fileType}

${ctx.fileType === "service" ? `
TESTANDO UM SERVICE:
- Use Test.createTestingModule() para criar o módulo de teste.
- Injete TODAS as dependências como mocks.
- O PrismaService (ou qualquer DB service) DEVE ser mockado completamente.
- Cada método do PrismaService usado no código deve ter um jest.fn().
- Use { provide: PrismaService, useValue: prismaMock } no providers.
- Se o service injeta outros services, mocke-os também.
- Verifique o constructor do service para saber TODAS as dependências.
` : ""}

${ctx.fileType === "controller" ? `
TESTANDO UM CONTROLLER:
- Use Test.createTestingModule() para criar o módulo de teste.
- Mocke TODOS os services injetados no controller.
- Teste os decorators (@Get, @Post, etc.) indiretamente via chamada dos métodos.
- Teste guards e pipes se existirem.
- Verifique status codes e tipos de resposta.
- Para endpoints autenticados, mocke o request com user: { id: ..., ... }.
` : ""}

${ctx.fileType === "resolver" ? `
TESTANDO UM RESOLVER (GraphQL):
- Use Test.createTestingModule() para criar o módulo de teste.
- Mocke TODOS os services injetados.
- Teste queries e mutations como métodos normais.
- Não precisa testar o schema GraphQL em si.
` : ""}

${ctx.fileType === "guard" ? `
TESTANDO UM GUARD:
- Mocke ExecutionContext adequadamente.
- Teste canActivate() retornando true e false.
- Teste com e sem token/credenciais.
- Mocke Reflector se usar @SetMetadata / @Public.
` : ""}

SETUP DO MÓDULO DE TESTE:
\`\`\`typescript
let service: NomeDoService;
let prisma: MockPrismaService; // ou o tipo correto

beforeEach(async () => {
  const module: TestingModule = await Test.createTestingModule({
    providers: [
      NomeDoService,
      { provide: PrismaService, useValue: prismaMock },
      // ... outros providers mockados
    ],
  }).compile();

  service = module.get<NomeDoService>(NomeDoService);
  prisma = module.get(PrismaService);
});
\`\`\`

IMPORT CORRETO DO SERVICE SENDO TESTADO:
  import { NomeDoService } from '${importPathForTest}';
  NUNCA use caminho absoluto ou alias (@/) para o arquivo sendo testado.
`;
}

function buildNextJSPromptSection(ctx: ProjectContext): string {
  return `
═══════════════════════════════════════════════════════
REGRAS NEXT.JS
═══════════════════════════════════════════════════════

TIPO DE ARQUIVO DETECTADO: ${ctx.fileType}

${ctx.fileType === "component" || ctx.fileType === "page" ? `
TESTANDO COMPONENTES/PAGES:
- Use @testing-library/react para renderização e interação.
- Use @testing-library/jest-dom para matchers como toBeInTheDocument().
- Mocke next/navigation: jest.mock('next/navigation', () => ({ useRouter: jest.fn(), usePathname: jest.fn(), useSearchParams: jest.fn() }))
- Mocke next/image se usado.
- Para Server Components: teste a função diretamente, não renderize.
- Para Client Components ('use client'): renderize normalmente.
- Use screen.getByRole, screen.getByText, screen.getByTestId para queries.
- Use userEvent (de @testing-library/user-event) ao invés de fireEvent quando possível.
- Mocke fetch com jest.fn() ou msw.
` : ""}

${ctx.fileType === "hook" ? `
TESTANDO HOOKS:
- Use renderHook() de @testing-library/react.
- Wrappe com providers se o hook usa context.
- Use act() para atualizações de estado.
- Teste todos os retornos e side effects.
` : ""}

${ctx.fileType === "api-route" ? `
TESTANDO API ROUTES (App Router):
- Importe a função handler (GET, POST, PUT, DELETE).
- Crie objetos NextRequest mockados.
- Verifique o NextResponse retornado (status, json).
- Mocke dependências externas (DB, serviços).
` : ""}

${ctx.fileType === "store" ? `
TESTANDO STORES (Zustand/Redux):
- Para Zustand: use store.getState() e store.setState().
- Resete o store entre testes.
- Teste cada action individualmente.
- Teste selectors se existirem.
` : ""}

${ctx.fileType === "context" ? `
TESTANDO CONTEXTS:
- Renderize um componente consumer dentro do provider.
- Teste valores default.
- Teste atualizações via actions do context.
` : ""}
`;
}

function buildExpoPromptSection(ctx: ProjectContext): string {
  return `
═══════════════════════════════════════════════════════
REGRAS EXPO / REACT NATIVE
═══════════════════════════════════════════════════════

TIPO DE ARQUIVO DETECTADO: ${ctx.fileType}

- Use @testing-library/react-native para renderização.
- NUNCA use @testing-library/react — é para web!
- Mocke módulos nativos: jest.mock('expo-secure-store'), jest.mock('expo-router'), etc.
- Para expo-router: jest.mock('expo-router', () => ({ useRouter: jest.fn(), useLocalSearchParams: jest.fn(), Link: 'Link' }))
- Para componentes com animações: mocke react-native-reanimated.
- Use screen.getByText, screen.getByTestId para queries.
- Use fireEvent de @testing-library/react-native.
- Para AsyncStorage: jest.mock('@react-native-async-storage/async-storage')
- Para APIs nativas (Camera, Location, etc.): sempre mocke o módulo expo inteiro.

${ctx.fileType === "screen" ? `
TESTANDO SCREENS:
- Mocke todas as dependências de navegação.
- Mocke chamadas de API.
- Teste estados de loading, error e success.
- Teste interações do usuário (toques, scroll, etc.).
` : ""}

${ctx.fileType === "hook" ? `
TESTANDO HOOKS (React Native):
- Use renderHook() de @testing-library/react-native.
- Mocke módulos nativos que o hook usa.
- Use act() para atualizações assíncronas.
` : ""}
`;
}

function buildPrismaPromptSection(prisma: PrismaContext): string {
  return `
═══════════════════════════════════════════════════════
SCHEMA PRISMA COMPLETO
═══════════════════════════════════════════════════════

VERSÃO: ${prisma.version ?? "desconhecida"}
IMPORT PATH: "${prisma.importPath}"
MODELOS: ${prisma.models.join(", ")}
ENUMS: ${prisma.enums.join(", ")}

\`\`\`prisma
${prisma.schema}
\`\`\`

REGRAS ABSOLUTAS DO PRISMA:
1. SEMPRE importe tipos e enums de '${prisma.importPath}' — NUNCA de outro path.
2. NUNCA use string literals ('ATIVA', 'PENDENTE') quando existir enum Prisma.
   Use: StatusAssinatura.ATIVA, NivelEnsino.EM, etc.
3. Para DateTime? (opcional): o tipo é Date | null, NUNCA boolean.
4. Para campos @default(now()): não forneça no create DTO, MAS inclua no mock de retorno.
5. Para campos @default(autoincrement()): idem — não no DTO, sim no mock.
6. Para relações (@relation): inclua as relações no mock se o código usa include/select.
7. Para campos com @unique: teste duplicação (deve lançar erro).
8. Para campos obrigatórios: SEMPRE inclua nos mocks, NUNCA omita.
9. Para Int vs Float: use number em ambos, mas documente qual é qual.
10. Para Decimal: use number no TypeScript, mas saiba que Prisma retorna Decimal object.

MOCK COMPLETO DO PRISMA:
- Crie mocks SOMENTE para os modelos e métodos USADOS no código.
- Exemplo correto:
  const prismaMock = {
${prisma.models.slice(0, 5).map(m => `    ${m.charAt(0).toLowerCase() + m.slice(1)}: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      count: jest.fn(),
      upsert: jest.fn(),
    },`).join("\n")}
  };

IMPORTANTE: Analise o código fonte e inclua APENAS os modelos e métodos realmente usados.
`;
}

// ═══════════════════════════════════════════════════════
// MAIN PROMPT BUILDER
// ═══════════════════════════════════════════════════════

function buildPrompt(
  filePath: string,
  fileName: string,
  code: string,
  ctx: ProjectContext,
  importPathForTest: string,
): string {
  const moduleName = path.basename(path.dirname(filePath));

  let prompt = `
Você é um engenheiro de testes sênior com 15 anos de experiência em TypeScript.
Seu código de teste DEVE compilar sem NENHUM erro de tipagem ou import.
Você tem acesso COMPLETO à estrutura do projeto — use-a.

═══════════════════════════════════════════════════════
MISSÃO
═══════════════════════════════════════════════════════
Gere um arquivo de teste PERFEITO para: ${fileName}
- Framework: ${ctx.framework.toUpperCase()}
- Test Runner: ${ctx.testRunner}
- Tipo de arquivo: ${ctx.fileType}
- Padrão de teste: .${ctx.testPattern}.ts
- Linguagem: ${ctx.language}

═══════════════════════════════════════════════════════
ESTRUTURA DO PROJETO
═══════════════════════════════════════════════════════
\`\`\`
${ctx.projectStructure}
\`\`\`

═══════════════════════════════════════════════════════
PATH ALIASES (tsconfig.json)
═══════════════════════════════════════════════════════
${Object.entries(ctx.pathAliases).length > 0
  ? Object.entries(ctx.pathAliases).map(([alias, target]) => `"${alias}" → "${target}"`).join("\n")
  : "Nenhum alias detectado — use apenas imports relativos."}

═══════════════════════════════════════════════════════
INFORMAÇÕES DO ARQUIVO
═══════════════════════════════════════════════════════
- Caminho completo: ${filePath}
- Nome: ${fileName}
- Módulo/Pasta: ${moduleName}
- Tipo detectado: ${ctx.fileType}
- Import no teste: import { ... } from '${importPathForTest}';
- O arquivo de teste ficará no MESMO diretório.

═══════════════════════════════════════════════════════
REGRAS DE IMPORT INVIOLÁVEIS
═══════════════════════════════════════════════════════

1. Para o ARQUIVO SENDO TESTADO:
   ✅ import { X } from '${importPathForTest}';
   ❌ NUNCA use @/, caminhos absolutos, ou caminhos que não existam.

2. Para OUTROS ARQUIVOS DO PROJETO:
   - OLHE a estrutura de pastas acima.
   - CALCULE o caminho relativo CORRETO do diretório do teste até o arquivo alvo.
   - Se existe um alias (ex: @/ → src/): você PODE usar o alias SE e SOMENTE SE
     o tsconfig.json do projeto o define E o test runner está configurado para resolvê-lo.
   - Em caso de dúvida, use caminho RELATIVO.

3. Para BIBLIOTECAS EXTERNAS:
   - Verifique se a lib existe no package.json antes de importar.
   - NÃO invente imports de libs que não estão instaladas.

4. Para ${ctx.testRunner === "jest" ? "JEST" : "VITEST"} globals:
   - ${ctx.testRunner === "jest"
      ? "describe, it, expect, jest, beforeEach, afterEach são GLOBAIS — NÃO importe."
      : "import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';"}
`;

  // Framework-specific sections
  if (ctx.framework === "nestjs") {
    prompt += buildNestJSPromptSection(ctx, fileName, importPathForTest);
  } else if (ctx.framework === "nextjs") {
    prompt += buildNextJSPromptSection(ctx);
  } else if (ctx.framework === "expo") {
    prompt += buildExpoPromptSection(ctx);
  }

  // Prisma section
  if (ctx.prisma) {
    prompt += buildPrismaPromptSection(ctx.prisma);
  }

  // Module context (NestJS)
  if (ctx.framework === "nestjs") {
    const moduleCtx = getModuleContext(filePath);
    if (moduleCtx) {
      prompt += `
═══════════════════════════════════════════════════════
MÓDULO NESTJS RELACIONADO
═══════════════════════════════════════════════════════
${moduleCtx}
`;
    }
  }

  // Test config
  const testConfig = getTestConfig();
  if (testConfig) {
    prompt += `
═══════════════════════════════════════════════════════
CONFIGURAÇÃO DO TEST RUNNER
═══════════════════════════════════════════════════════
${testConfig}
`;
  }

  // Imported files context
  if (ctx.importedFilesContext) {
    prompt += `
═══════════════════════════════════════════════════════
ARQUIVOS IMPORTADOS PELO CÓDIGO (DTOs, tipos, serviços, etc.)
═══════════════════════════════════════════════════════
ESTES ARQUIVOS EXISTEM NO PROJETO. Use os MESMOS imports que o código fonte usa.
Se o código faz: import { CreateDto } from './dto/create.dto';
Então no teste faça: import { CreateDto } from './dto/create.dto';

${ctx.importedFilesContext}
`;
  }

  // Existing test example
  if (ctx.existingTestExample) {
    prompt += `
═══════════════════════════════════════════════════════
EXEMPLOS DE TESTES EXISTENTES NO PROJETO
═══════════════════════════════════════════════════════
SIGA EXATAMENTE o mesmo estilo, estrutura e padrões destes testes:

${ctx.existingTestExample}
`;
  }

  prompt += `
═══════════════════════════════════════════════════════
REGRAS DE MOCKING
═══════════════════════════════════════════════════════

1. MOCKS DEVEM SER TYPE-SAFE:
   - TODOS os campos obrigatórios do tipo DEVEM estar presentes.
   - NUNCA use 'as any' para contornar tipagem.
   - Se o retorno é um tipo Prisma, inclua TODOS os campos do model.
   - Use factory functions para mocks reutilizáveis:
     const createMockEntity = (overrides: Partial<Entity> = {}): Entity => ({
       id: 1, name: 'Test', createdAt: new Date(), updatedAt: new Date(),
       ...overrides,
     });

2. MOCK DE DATE:
   ✅ jest.spyOn(Date, 'now').mockReturnValue(fixedTimestamp);
   ❌ NUNCA jest.spyOn(global, 'Date') — quebra construção de Date.
   - Sempre restaure: jest.restoreAllMocks() no afterEach.

3. MOCK DE DEPENDÊNCIAS:
   - Analise o constructor/imports do arquivo para identificar TODAS as dependências.
   - Cada dependência deve ser mockada com jest.fn() para cada método usado.
   - ${ctx.testRunner === "vitest" ? "Use vi.fn() ao invés de jest.fn()" : "Use jest.fn()"}

4. MOCKS ENCADEADOS:
   - Para múltiplas chamadas do mesmo método, use mockResolvedValueOnce().
   - Documente com comentários qual chamada cada mock representa.

5. RESET DE MOCKS:
   - Use ${ctx.testRunner === "jest" ? "jest.clearAllMocks()" : "vi.clearAllMocks()"} no beforeEach.
   - Use ${ctx.testRunner === "jest" ? "jest.restoreAllMocks()" : "vi.restoreAllMocks()"} no afterEach.

═══════════════════════════════════════════════════════
COBERTURA E EDGE CASES
═══════════════════════════════════════════════════════

Para CADA método público, inclua NO MÍNIMO:
✅ Happy path com dados completos
✅ Entidade não encontrada (NotFoundException/BadRequestException)
✅ Validação de regra de negócio (se aplicável)
✅ Arrays/listas vazias
✅ Divisão por zero retornando 0 (NUNCA NaN ou Infinity)
✅ Valores null/undefined com defaults
✅ Campos opcionais ausentes
✅ Múltiplos registros (quando retorna lista)

Meta: >= 90% de cobertura de branches.

═══════════════════════════════════════════════════════
FORMATO E QUALIDADE
═══════════════════════════════════════════════════════

1. Use describe() agrupando por método público.
2. Use it() com descrições claras em inglês: "should return X when Y".
3. Siga o padrão AAA (Arrange, Act, Assert) com linhas em branco separando.
4. NUNCA deixe assertions genéricas (expect(result).toBeDefined() sozinho é fraco).
5. Compare valores específicos: expect(result.name).toBe('esperado').
6. Para erros, teste mensagem e tipo: expect(() => ...).toThrow(BadRequestException).
7. Mantenha cada teste focado em UMA coisa.
8. NÃO crie testes redundantes.

═══════════════════════════════════════════════════════
VERIFICAÇÃO FINAL (CHECKLIST MENTAL)
═══════════════════════════════════════════════════════

Antes de gerar o código, verifique MENTALMENTE:
□ Todos os imports resolvem para arquivos que EXISTEM na estrutura de pastas?
□ Todos os tipos estão corretos (sem 'as any', sem campos faltando)?
□ O mock do Prisma usa o import path correto (${ctx.prisma?.importPath ?? "N/A"})?
□ Os enums do Prisma são importados e usados (não strings)?
□ O constructor do service/controller foi analisado para listar TODAS as dependências?
□ Cada jest.fn() tem o tipo de retorno correto via mockResolvedValue?
□ Os testes cobrem happy path + edge cases para cada método público?
□ O arquivo compila sem erros: npx tsc --noEmit?

═══════════════════════════════════════════════════════
CÓDIGO A TESTAR
═══════════════════════════════════════════════════════
\`\`\`typescript
${code}
\`\`\`

═══════════════════════════════════════════════════════
RESPOSTA
═══════════════════════════════════════════════════════
Responda APENAS com o código TypeScript puro do arquivo de teste.
NÃO inclua \`\`\`typescript, \`\`\` ou qualquer marcador markdown.
NÃO inclua explicações, comentários sobre o que foi feito, ou texto fora do código.
Inclua TODOS os imports necessários nas primeiras linhas.
`;

  return prompt;
}

// ═══════════════════════════════════════════════════════
// MAIN EXPORT
// ═══════════════════════════════════════════════════════

export async function generateTestForFile(filePath: string) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Arquivo não encontrado: ${filePath}`);
  }

  const code = fs.readFileSync(filePath, "utf-8");
  const fileName = path.basename(filePath);
  const fileNameWithoutExt = fileName.replace(/\.(ts|tsx)$/, "");
  const importPathForTest = `./${fileNameWithoutExt}`;

  // Collect all project context
  const ctx = collectProjectContext(filePath, code);

  console.log(`📋 Framework detectado: ${ctx.framework}`);
  console.log(`🧪 Test runner: ${ctx.testRunner}`);
  console.log(`📁 Tipo de arquivo: ${ctx.fileType}`);
  console.log(`📝 Padrão de teste: .${ctx.testPattern}.ts`);
  if (ctx.prisma) {
    console.log(`🗄️  Prisma v${ctx.prisma.version ?? "?"} — ${ctx.prisma.models.length} models, ${ctx.prisma.enums.length} enums`);
  }

  const ragContext = await getFormattedRagContext(`padrões de testes e mocks para ${ctx.framework} e ${ctx.fileType}`, 3);
  let prompt = buildPrompt(filePath, fileName, code, ctx, importPathForTest);
  if (ragContext) {
    prompt = `${ragContext}\n\n${prompt}`;
  }

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    let text = response.text();

    // Remove blocos de código markdown se existirem (múltiplos padrões)
    text = text
      .replace(/^```(?:typescript|ts|javascript|js)?\s*\n?/gm, "")
      .replace(/\n?```\s*$/gm, "")
      .trim();

    const testPath = filePath.replace(/\.(ts|tsx)$/, `.${ctx.testPattern}.$1`).replace(
      /\.\$1$/,
      filePath.endsWith(".tsx") ? ".tsx" : ".ts"
    );

    // Fix the test path more reliably
    const ext = filePath.endsWith(".tsx") ? ".tsx" : ".ts";
    const finalTestPath = filePath.replace(/\.(ts|tsx)$/, `.${ctx.testPattern}${ext}`);

    if (fs.existsSync(finalTestPath)) {
      console.warn(`⚠️  Arquivo ${finalTestPath} já existe e será sobrescrito`);
    }

    fs.writeFileSync(finalTestPath, text);

    console.log(`✅ Teste gerado: ${finalTestPath}`);

    return finalTestPath;
  } catch (error) {
    throw new Error(
      `Erro ao gerar testes: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}