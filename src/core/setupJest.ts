import fs from "fs";
import { installDevDeps, type PackageManager } from "./packageManager.js";
import { type Preset, getDefaultPreset } from "./presets.js";

export function installJestDeps(pm: PackageManager, preset?: Preset): void {
  const p = preset ?? getDefaultPreset();
  const deps = ["jest", "@types/jest", "ts-jest", ...p.extraJestDeps];

  console.log("📥 Instalando Jest e dependências de teste...");
  try {
    installDevDeps(pm, deps);
  } catch (error) {
    console.error("❌ Erro ao instalar dependências de teste:", error);
    throw error;
  }
}

export function createJestConfig(preset?: Preset): void {
  const p = preset ?? getDefaultPreset();

  const packageJson = fs.existsSync("package.json")
    ? JSON.parse(fs.readFileSync("package.json", "utf-8"))
    : {};
  const hasJestInPackageJson = packageJson.jest !== undefined;
  const hasJestConfigFile =
    fs.existsSync("jest.config.js") || fs.existsSync("jest.config.ts");

  if (hasJestInPackageJson || hasJestConfigFile) {
    console.log("\n⚙️  Configuração do Jest já existe, pulando...");
    return;
  }

  const testExt = p.testPattern === "spec" ? "spec" : "test";
  const coverageIgnores = p.coverageIgnore.map(i => `    "${i}"`).join(",\n");

  // Preset Expo usa jest-expo como preset ao invés de ts-jest
  const jestPreset = p.extraJestDeps.includes("jest-expo") ? "jest-expo" : "ts-jest";

  console.log(`\n⚙️  Criando jest.config.js (preset: ${p.name})...`);
  const jestConfig = `module.exports = {
  preset: '${jestPreset}',
  testEnvironment: "${p.jestEnv}",
  testMatch: [
    "**/*.test.ts",
    "**/*.test.tsx",
    "**/*.spec.ts",
    "**/*.spec.tsx",
    "**/test/**/*.ts"
  ],
  testPathIgnorePatterns: [
    "/node_modules/",
    "/dist/",
    "/.next/",
    "/android/",
    "/ios/"
  ],
  collectCoverage: true,
  coverageDirectory: "coverage",
  coverageReporters: ["json", "json-summary", "lcov", "text"],
  collectCoverageFrom: [
    "src/**/*.ts",
    "src/**/*.tsx",
    "!src/**/*.${testExt}.ts",
    "!src/**/*.${testExt}.tsx",
${coverageIgnores}
  ],
  coverageThreshold: {
    global: {
      branches: 70,
      functions: 70,
      lines: 70,
      statements: 70
    }
  },
  moduleNameMapper: {
    "^@/(.*)$": "<rootDir>/src/$1"
  }
};
`;
  fs.writeFileSync("jest.config.js", jestConfig);
}
