import { execSync } from "child_process";

export function runBuild() {
  console.log("➡ Build...");
  execSync("npm run build", { stdio: "inherit" });
}