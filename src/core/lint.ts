import { execSync } from "child_process";

export function runLint() {
  console.log("➡ Lint...");
  execSync("npm run lint", { stdio: "inherit" });
}