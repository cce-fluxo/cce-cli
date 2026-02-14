import { Command } from "commander";
import chalk from "chalk";
import { execSync } from "child_process";
import fs from "fs";

export const doctorCommand = new Command("doctor")
  .description("Verifica ambiente do desenvolvedor")
  .action(() => {
    console.log(chalk.bold("🔎 Verificando ambiente...\n"));

    let issues = 0;

    // Verifica Node.js
    const nodeVersion = process.version;
    const nodeMajor = parseInt(nodeVersion.slice(1).split('.')[0]);
    console.log(chalk.bold("Node.js:"), nodeVersion);
    if (nodeMajor < 20) {
      console.log(chalk.red("  ⚠ Recomendado Node 20 ou superior"));
      issues++;
    } else {
      console.log(chalk.green("  ✅ Node OK"));
    }

    // Verifica npm/yarn/pnpm
    console.log();
    const hasYarnLock = fs.existsSync("yarn.lock");
    const hasPnpmLock = fs.existsSync("pnpm-lock.yaml");
    const hasPackageLock = fs.existsSync("package-lock.json");

    try {
      const npmVersion = execSync("npm --version", { encoding: "utf-8" }).trim();
      console.log(chalk.bold("npm:"), npmVersion);
      if (hasPackageLock) {
        console.log(chalk.green("  ✅ Usando npm"));
      }
    } catch {
      console.log(chalk.yellow("  ⚠ npm não encontrado"));
    }

    try {
      const yarnVersion = execSync("yarn --version", { encoding: "utf-8" }).trim();
      console.log(chalk.bold("Yarn:"), yarnVersion);
      if (hasYarnLock) {
        console.log(chalk.green("  ✅ Usando Yarn"));
      }
    } catch {
      // Yarn não instalado
    }

    try {
      const pnpmVersion = execSync("pnpm --version", { encoding: "utf-8" }).trim();
      console.log(chalk.bold("pnpm:"), pnpmVersion);
      if (hasPnpmLock) {
        console.log(chalk.green("  ✅ Usando pnpm"));
      }
    } catch {
      // pnpm não instalado
    }

    // Verifica Git
    console.log();
    try {
      const gitVersion = execSync("git --version", { encoding: "utf-8" }).trim();
      console.log(chalk.bold("Git:"), gitVersion);
      console.log(chalk.green("  ✅ Git instalado"));
    } catch {
      console.log(chalk.red("  ⚠ Git não encontrado"));
      issues++;
    }

    // Verifica package.json
    console.log();
    if (fs.existsSync("package.json")) {
      console.log(chalk.green("✅ package.json encontrado"));
      
      const packageJson = JSON.parse(fs.readFileSync("package.json", "utf-8"));
      
      // Verifica scripts
      if (packageJson.scripts?.test) {
        console.log(chalk.green("  ✅ Script de teste configurado"));
      } else {
        console.log(chalk.yellow("  ⚠ Script de teste não encontrado"));
      }

      // Verifica Jest
      const hasJest = packageJson.devDependencies?.jest || packageJson.dependencies?.jest;
      if (hasJest) {
        console.log(chalk.green("  ✅ Jest instalado"));
      } else {
        console.log(chalk.yellow("  ⚠ Jest não instalado (use 'cce init')"));
      }

      // Verifica TypeScript
      const hasTS = packageJson.devDependencies?.typescript || packageJson.dependencies?.typescript;
      if (hasTS) {
        console.log(chalk.green("  ✅ TypeScript instalado"));
      } else {
        console.log(chalk.yellow("  ⚠ TypeScript não encontrado"));
      }
    } else {
      console.log(chalk.red("⚠ package.json não encontrado"));
      issues++;
    }

    // Verifica tsconfig.json
    if (fs.existsSync("tsconfig.json")) {
      console.log(chalk.green("✅ tsconfig.json encontrado"));
    } else {
      console.log(chalk.yellow("⚠ tsconfig.json não encontrado"));
    }

    // Verifica jest.config
    if (fs.existsSync("jest.config.js") || fs.existsSync("jest.config.ts")) {
      console.log(chalk.green("✅ Jest configurado"));
    } else {
      console.log(chalk.yellow("⚠ Configuração do Jest não encontrada"));
    }

    // Resumo
    console.log();
    if (issues === 0) {
      console.log(chalk.green.bold("✅ Ambiente OK! Tudo pronto para desenvolvimento."));
    } else {
      console.log(chalk.yellow.bold(`⚠ ${issues} problema(s) encontrado(s). Verifique as mensagens acima.`));
    }
  });