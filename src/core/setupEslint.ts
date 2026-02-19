import fs from "fs";
import { execSync } from "child_process";
import { installDevDeps, type PackageManager } from "./packageManager.js";

const ESLINT_PACKAGES = [
    "eslint",
    "@typescript-eslint/parser",
    "@typescript-eslint/eslint-plugin",
    "typescript-eslint",
];

export function installEslintDeps(pm: PackageManager): void {
    console.log("\n📥 Instalando ESLint e dependências...");
    try {
        if (pm === "npm") {
            // npm precisa de --legacy-peer-deps para ESLint
            const pkgList = ESLINT_PACKAGES.join(" ");
            execSync(
                `npm install --save-dev ${pkgList} --legacy-peer-deps`,
                { stdio: "inherit" }
            );
        } else {
            installDevDeps(pm, ESLINT_PACKAGES);
        }
    } catch (error) {
        console.error("❌ Erro ao instalar ESLint:", error);
        throw error;
    }
}

export function createEslintConfig(): void {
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
}
