import { execSync } from "child_process";

export function runLint() {
  console.log("➡ Corrigindo problemas automáticos do Lint...");
  try {
    execSync("npm run lint:fix", { stdio: "inherit" });
  } catch (error) {
    // Se houver erros que não podem ser corrigidos automaticamente, continua
    console.log("\n⚠️  Alguns problemas não puderam ser corrigidos automaticamente\n");
  }
  
  console.log("\n➡ Verificando Lint...");
  execSync("npm run lint", { stdio: "inherit" });
}