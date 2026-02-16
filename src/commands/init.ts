import { Command } from "commander";
import fs from "fs";
import { execSync } from "child_process";

export const initCommand = new Command("init")
    .description("Inicializa padrão da CCE CLI no projeto")
    .action(() => {
        console.log("🚀 Inicializando o projeto com o padrão da CCE CLI...\n");

        // Detecta o gerenciador de pacotes
        const hasYarnLock = fs.existsSync("yarn.lock");
        const hasPnpmLock = fs.existsSync("pnpm-lock.yaml");
        const packageManager = hasYarnLock ? "yarn" : hasPnpmLock ? "pnpm" : "npm";

        console.log(`📦 Detectado gerenciador de pacotes: ${packageManager}\n`);

        // Instala Jest e dependências
        console.log("📥 Instalando Jest e dependências de teste...");
        try {
            const jestCmd = packageManager === "yarn" 
                ? "yarn add -D jest @types/jest ts-jest"
                : packageManager === "pnpm"
                ? "pnpm add -D jest @types/jest ts-jest"
                : "npm install --save-dev jest @types/jest ts-jest";
            
            execSync(jestCmd, { stdio: "inherit" });
        } catch (error) {
            console.error("❌ Erro ao instalar dependências de teste:", error);
            return;
        }

        // Instala ESLint e dependências
        console.log("\n📥 Instalando ESLint e dependências...");
        try {
            const eslintCmd = packageManager === "yarn"
                ? "yarn add -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin typescript-eslint"
                : packageManager === "pnpm"
                ? "pnpm add -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin typescript-eslint"
                : "npm install --save-dev eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin typescript-eslint --legacy-peer-deps";
            
            execSync(eslintCmd, { stdio: "inherit" });
        } catch (error) {
            console.error("❌ Erro ao instalar ESLint:", error);
            return;
        }

        // Cria configuração do Jest (apenas se não existir)
        const packageJson = fs.existsSync("package.json") 
            ? JSON.parse(fs.readFileSync("package.json", "utf-8")) 
            : {};
        const hasJestInPackageJson = packageJson.jest !== undefined;
        const hasJestConfigFile = fs.existsSync("jest.config.js") || fs.existsSync("jest.config.ts");

        if (!hasJestInPackageJson && !hasJestConfigFile) {
            console.log("\n⚙️  Criando jest.config.js...");
            const jestConfig = `module.exports = {
  preset: 'ts-jest',
  testEnvironment: "node",
  // Suporta tanto .test.ts quanto .spec.ts (padrão NestJS)
  testMatch: [
    "**/*.test.ts",
    "**/*.spec.ts",
    "**/test/**/*.ts"
  ],
  // Ignora diretórios comuns
  testPathIgnorePatterns: [
    "/node_modules/",
    "/dist/",
    "/.next/"
  ],
  // Cobertura de código
  collectCoverage: true,
  coverageDirectory: "coverage",
  coverageReporters: ["json", "json-summary", "lcov", "text"],
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/**/*.spec.ts",
    "!src/**/*.test.ts",
    "!src/**/*.module.ts",
    "!src/main.ts",
    "!src/**/index.ts"
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  },
  // Suporte a paths do tsconfig
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1"
  }
};
`;
            fs.writeFileSync("jest.config.js", jestConfig);
        } else {
            console.log("\n⚙️  Configuração do Jest já existe, pulando...");
        }

        // Cria configuração do ESLint (novo formato flat config para ESLint v9+)
        console.log("⚙️  Criando eslint.config.js...");
        const eslintConfig = `import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: ['node_modules/', 'dist/', 'coverage/', '*.config.js', 'src/generated/**', '.next/**', 'out/**'],
  },
  ...tseslint.configs.recommended,
  {
    files: ['**/*.ts', '**/*.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', }],
    },
  }
);
`;
        fs.writeFileSync("eslint.config.js", eslintConfig);

        // Remove arquivos antigos se existirem
        if (fs.existsSync(".eslintrc.json")) {
            fs.unlinkSync(".eslintrc.json");
            console.log("🗑️  Removido .eslintrc.json (formato antigo)");
        }
        if (fs.existsSync(".eslintignore")) {
            fs.unlinkSync(".eslintignore");
            console.log("🗑️  Removido .eslintignore (formato antigo)");
        }

        // Atualiza package.json com scripts
        console.log("⚙️  Atualizando package.json...");
        if (fs.existsSync("package.json")) {
            const packageJson = JSON.parse(fs.readFileSync("package.json", "utf-8"));
            packageJson.scripts = packageJson.scripts || {};
            packageJson.scripts.test = "jest";
            packageJson.scripts.lint = "eslint . --cache";
            packageJson.scripts["lint:fix"] = "eslint . --cache --fix";
            
            // Adiciona script de build se não existir
            if (!packageJson.scripts.build) {
                packageJson.scripts.build = "tsc";
            }
            
            fs.writeFileSync("package.json", JSON.stringify(packageJson, null, 2));
        }

        console.log("\n✅ Projeto inicializado com sucesso!");
        console.log("\n📋 Próximos passos:");
        console.log("  1. Execute 'cce check' antes de fazer push");
    });