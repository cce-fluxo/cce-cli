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
                ? "yarn add -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin"
                : packageManager === "pnpm"
                ? "pnpm add -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin"
                : "npm install --save-dev eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin --legacy-peer-deps";
            
            execSync(eslintCmd, { stdio: "inherit" });
        } catch (error) {
            console.error("❌ Erro ao instalar ESLint:", error);
            return;
        }

        // Cria configuração do Jest
        console.log("\n⚙️  Criando jest.config.js...");
        const jestConfig = `module.exports = {
  preset: 'ts-jest',
  testEnvironment: "node",
  collectCoverage: true,
  coverageDirectory: "coverage",
  coverageReporters: ["json", "json-summary", "lcov", "text"],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  }
};
`;
        fs.writeFileSync("jest.config.js", jestConfig);

        // Cria configuração do ESLint
        console.log("⚙️  Criando .eslintrc.json...");
        const eslintConfig = {
            parser: "@typescript-eslint/parser",
            extends: ["eslint:recommended", "plugin:@typescript-eslint/recommended"],
            parserOptions: {
                ecmaVersion: 2020,
                sourceType: "module"
            },
            rules: {
                "@typescript-eslint/no-explicit-any": "warn",
                "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_" }]
            }
        };
        fs.writeFileSync(".eslintrc.json", JSON.stringify(eslintConfig, null, 2));

        // Cria .eslintignore
        console.log("⚙️  Criando .eslintignore...");
        const eslintIgnore = `node_modules/
dist/
coverage/
*.config.js
`;
        fs.writeFileSync(".eslintignore", eslintIgnore);

        // Atualiza package.json com scripts
        console.log("⚙️  Atualizando package.json...");
        if (fs.existsSync("package.json")) {
            const packageJson = JSON.parse(fs.readFileSync("package.json", "utf-8"));
            packageJson.scripts = packageJson.scripts || {};
            packageJson.scripts.test = "jest";
            packageJson.scripts.lint = "eslint . --ext .ts,.tsx";
            packageJson.scripts["lint:fix"] = "eslint . --ext .ts,.tsx --fix";
            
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