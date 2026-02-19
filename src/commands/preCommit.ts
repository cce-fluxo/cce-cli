import { Command } from "commander";
import { execSync } from "child_process";
import fs from "fs";
import { detectPackageManager, installDevDeps } from "../core/packageManager.js";

export const preCommitCommand = new Command("pre-commit")
    .description("Configura husky para rodar quality gate antes de cada commit")
    .action(() => {
        console.log("🔧 Configurando pre-commit hook com Husky...\n");

        const pm = detectPackageManager();

        // Instala husky
        console.log("📥 Instalando Husky...");
        try {
            installDevDeps(pm, ["husky"]);
        } catch (error) {
            console.error("❌ Erro ao instalar Husky:", error);
            return;
        }

        // Inicializa husky
        console.log("\n⚙️  Inicializando Husky...");
        try {
            execSync("npx husky init", { stdio: "inherit" });
        } catch (error) {
            // husky init pode falhar se já estiver inicializado
            console.log("⚠️  Husky já inicializado ou erro na inicialização");
        }

        // Cria o hook pre-commit
        const huskyDir = ".husky";
        if (!fs.existsSync(huskyDir)) {
            fs.mkdirSync(huskyDir, { recursive: true });
        }

        const preCommitHook = `npx cce check
`;
        fs.writeFileSync(`${huskyDir}/pre-commit`, preCommitHook);
        console.log("⚙️  Criando .husky/pre-commit...");

        // Adiciona script prepare no package.json
        if (fs.existsSync("package.json")) {
            const packageJson = JSON.parse(fs.readFileSync("package.json", "utf-8"));
            packageJson.scripts = packageJson.scripts || {};
            packageJson.scripts.prepare = "husky";
            fs.writeFileSync("package.json", JSON.stringify(packageJson, null, 2));
            console.log("⚙️  Adicionando script 'prepare' ao package.json...");
        }

        console.log("\n✅ Pre-commit hook configurado!");
        console.log("   Agora 'cce check' será executado automaticamente antes de cada commit.");
    });
