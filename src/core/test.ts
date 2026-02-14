import { execSync } from "child_process";

export function runTests() {
  console.log("➡ Testes...");
  execSync("npm test", { stdio: "inherit" });
}