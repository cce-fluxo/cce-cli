import fs from "fs";
import { type Preset, getDefaultPreset } from "./presets.js";

function buildWorkflow(preset: Preset): string {
  const extraSteps = preset.ciExtraSteps.length > 0
    ? "\n" + preset.ciExtraSteps.join("\n\n") + "\n"
    : "";

  return `name: CI - CCE Quality Gate

on:
  push:
    branches: [main, develop]
  pull_request:
    branches: [main, develop]

jobs:
  quality-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 20

      - name: Configure GitHub Packages
        run: |
          echo "@cce-fluxo:registry=https://npm.pkg.github.com" >> .npmrc
          echo "//npm.pkg.github.com/:_authToken=\${{ secrets.GH_PACKAGES_TOKEN }}" >> .npmrc

      - name: Install dependencies
        run: npm ci

      - name: Install CCE CLI
        run: npm install -g @cce-fluxo/cli
        env:
          NODE_AUTH_TOKEN: \${{ secrets.GH_PACKAGES_TOKEN }}
${extraSteps}
      - name: Run Quality Gate
        run: cce check

      - name: Enforce CI Rules
        run: cce enforce
`;
}

export function createCIWorkflow(preset?: Preset): void {
  const p = preset ?? getDefaultPreset();
  const workflowDir = ".github/workflows";

  if (!fs.existsSync(workflowDir)) {
    fs.mkdirSync(workflowDir, { recursive: true });
  }

  const workflowPath = `${workflowDir}/ci.yml`;
  fs.writeFileSync(workflowPath, buildWorkflow(p));
  console.log(`⚙️  Criando .github/workflows/ci.yml (preset: ${p.name})...`);
}
