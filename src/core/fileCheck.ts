import { execSync } from "child_process";
import fs from "fs";

export function checkNewFilesHaveTests() {
  const diff = execSync("git diff --name-only origin/main")
    .toString()
    .split("\n")
    .filter(Boolean);

  const newTsFiles = diff.filter(f => f.endsWith(".ts"));

  for (const file of newTsFiles) {
    const testFile = file.replace(".ts", ".test.ts");

    if (!fs.existsSync(testFile)) {
      throw new Error(`Arquivo ${file} não possui teste.`);
    }
  }
}