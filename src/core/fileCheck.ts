import { execSync } from "child_process";
import fs from "fs";

// Arquivos que normalmente não precisam de teste
const IGNORE_PATTERNS = [
  /\.test\.ts$/,
  /\.spec\.ts$/,
  /\.d\.ts$/,
  /\.module\.ts$/,
  /\.dto\.ts$/,
  /\.entity\.ts$/,
  /\.enum\.ts$/,
  /\.interface\.ts$/,
  /index\.ts$/,
  /main\.ts$/,
  /app\.ts$/,
];

function shouldRequireTest(file: string): boolean {
  // Só verifica arquivos dentro de src/
  if (!file.startsWith("src/")) return false;

  return !IGNORE_PATTERNS.some(pattern => pattern.test(file));
}

export function checkNewFilesHaveTests() {
  const diff = execSync("git diff --name-only origin/main")
    .toString()
    .split("\n")
    .filter(Boolean);

  const newTsFiles = diff.filter(f => f.endsWith(".ts") && shouldRequireTest(f));

  const missing: string[] = [];

  for (const file of newTsFiles) {
    const testFile = file.replace(".ts", ".test.ts");
    const specFile = file.replace(".ts", ".spec.ts");

    if (!fs.existsSync(testFile) && !fs.existsSync(specFile)) {
      missing.push(file);
    }
  }

  if (missing.length > 0) {
    console.log("\n❌ Arquivos sem teste:");
    missing.forEach(f => console.log(`   - ${f}`));
    throw new Error(`${missing.length} arquivo(s) sem teste correspondente (.test.ts ou .spec.ts).`);
  }
}