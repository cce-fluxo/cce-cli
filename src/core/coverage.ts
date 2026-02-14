import fs from "fs";

export function runCoverage() {
  console.log("➡ Verificando coverage...");

  const coverageFile = "coverage/coverage-summary.json";

  if (!fs.existsSync(coverageFile)) {
    throw new Error("Coverage não encontrado.");
  }

  const data = JSON.parse(fs.readFileSync(coverageFile, "utf-8"));

  const coverage = data.total.lines.pct;

  if (coverage < 70) {
    throw new Error("Coverage abaixo de 70%");
  }

  console.log("✅ Coverage OK:", coverage, "%");
}