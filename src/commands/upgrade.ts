import { Command } from "commander";
import { execSync } from "child_process";
import chalk from "chalk";
import fs from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

export const upgradeCommand = new Command("upgrade")
    .description("Atualiza a CCE CLI para a versão mais recente")
    .action(() => {
        console.log(chalk.bold("🔄 Verificando atualizações...\n"));

        // Lê a versão atual
        const __filename = fileURLToPath(import.meta.url);
        const __dirname = dirname(__filename);
        const packageJson = JSON.parse(
            fs.readFileSync(join(__dirname, "../package.json"), "utf-8")
        );
        const currentVersion = packageJson.version;
        console.log(`  Versão atual: ${chalk.cyan(currentVersion)}`);

        // Busca a versão mais recente no registry
        let latestVersion: string;
        try {
            latestVersion = execSync(
                "npm view @cce-fluxo/cli version 2>/dev/null",
                { encoding: "utf-8" }
            ).trim();
        } catch {
            console.log(chalk.yellow("\n⚠️  Não foi possível verificar a versão mais recente."));
            console.log(chalk.dim("   Verifique sua conexão ou configuração do GitHub Packages."));
            return;
        }

        console.log(`  Versão mais recente: ${chalk.cyan(latestVersion)}`);

        if (currentVersion === latestVersion) {
            console.log(chalk.green("\n✅ Você já está na versão mais recente!"));
            return;
        }

        // Atualiza
        console.log(chalk.yellow(`\n📥 Atualizando de ${currentVersion} para ${latestVersion}...`));
        try {
            execSync("npm install -g @cce-fluxo/cli@latest", { stdio: "inherit" });
            console.log(chalk.green(`\n✅ Atualizado para v${latestVersion} com sucesso!`));
        } catch (error) {
            console.error(chalk.red("\n❌ Erro ao atualizar:"), error);
            console.log(chalk.dim("   Tente manualmente: npm install -g @cce-fluxo/cli@latest"));
        }
    });
