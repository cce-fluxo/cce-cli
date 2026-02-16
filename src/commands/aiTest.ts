import { Command } from "commander";
import { execSync } from "child_process";
import { generateTestForFile } from "../ai/generateTests.js";

export const aiTestCommand = new Command("ai:test")
  .description("Gera testes automaticamente usando Gemini")
  .option("--run", "Executa os testes após gerar")
  .action(async (options) => {
    const changedFiles = execSync("git diff --name-only")
      .toString()
      .split("\n")
      .filter(f => f.endsWith(".ts") && !f.endsWith(".test.ts") && !f.endsWith(".spec.ts"));

    if (changedFiles.length === 0) {
      console.log("Nenhum arquivo TypeScript alterado.");
      return;
    }

    const generatedTests: string[] = [];

    for (const file of changedFiles) {
      console.log(`Gerando teste para ${file}...`);
      try {
        const testPath = await generateTestForFile(file);
        generatedTests.push(testPath);
        console.log(`✅ Teste criado: ${testPath}`);
      } catch (error) {
        console.error(`❌ Erro ao gerar teste para ${file}:`, error);
      }
    }

    if (options.run && generatedTests.length > 0) {
      console.log("\n➡ Executando testes gerados...");
      try {
        execSync(`npm test -- ${generatedTests.join(" ")}`, { stdio: "inherit" });
      } catch (error) {
        console.error("❌ Alguns testes falharam");
        process.exit(1);
      }
    }
  });