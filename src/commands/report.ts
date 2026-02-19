import { Command } from "commander";
import chalk from "chalk";
import fs from "fs";
import { execSync } from "child_process";
import path from "path";

function getCoverage(): { lines: number; branches: number; functions: number; statements: number } | null {
    const coverageFile = "coverage/coverage-summary.json";
    if (!fs.existsSync(coverageFile)) {
        return null;
    }
    const data = JSON.parse(fs.readFileSync(coverageFile, "utf-8"));
    return {
        lines: data.total.lines.pct,
        branches: data.total.branches.pct,
        functions: data.total.functions.pct,
        statements: data.total.statements.pct,
    };
}

function countFilesWithoutTests(): { total: number; missing: string[] } {
    const IGNORE_PATTERNS = [
        /\.test\.tsx?$/,
        /\.spec\.tsx?$/,
        /\.d\.ts$/,
        /\.module\.ts$/,
        /\.dto\.ts$/,
        /\.entity\.ts$/,
        /\.enum\.ts$/,
        /\.interface\.ts$/,
        /index\.ts$/,
        /main\.ts$/,
        /app\.ts$/,
        /_layout\.tsx?$/,
        /\+not-found\.tsx?$/,
    ];

    const srcDir = "src";
    if (!fs.existsSync(srcDir)) {
        return { total: 0, missing: [] };
    }

    const allFiles = getAllTsFiles(srcDir);
    const testable = allFiles.filter(f => !IGNORE_PATTERNS.some(p => p.test(f)));
    const missing: string[] = [];

    for (const file of testable) {
        const testFile = file.replace(/\.tsx?$/, ".test.ts");
        const testFileTsx = file.replace(/\.tsx?$/, ".test.tsx");
        const specFile = file.replace(/\.tsx?$/, ".spec.ts");
        const specFileTsx = file.replace(/\.tsx?$/, ".spec.tsx");

        if (
            !fs.existsSync(testFile) &&
            !fs.existsSync(testFileTsx) &&
            !fs.existsSync(specFile) &&
            !fs.existsSync(specFileTsx)
        ) {
            missing.push(file);
        }
    }

    return { total: testable.length, missing };
}

function getAllTsFiles(dir: string): string[] {
    const files: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory() && !["node_modules", "dist", ".next", "coverage", "generated"].includes(entry.name)) {
            files.push(...getAllTsFiles(fullPath));
        } else if (entry.isFile() && /\.tsx?$/.test(entry.name)) {
            files.push(fullPath);
        }
    }

    return files;
}

function getLintErrors(): { errors: number; warnings: number } | null {
    try {
        const result = execSync("npx eslint . --format json --cache 2>/dev/null", {
            encoding: "utf-8",
            stdio: ["pipe", "pipe", "pipe"],
        });
        const data = JSON.parse(result);
        let errors = 0;
        let warnings = 0;
        for (const file of data) {
            errors += file.errorCount;
            warnings += file.warningCount;
        }
        return { errors, warnings };
    } catch (error: any) {
        // ESLint retorna exit code != 0 quando há erros
        try {
            const data = JSON.parse(error.stdout);
            let errors = 0;
            let warnings = 0;
            for (const file of data) {
                errors += file.errorCount;
                warnings += file.warningCount;
            }
            return { errors, warnings };
        } catch {
            return null;
        }
    }
}

function coverageBar(pct: number): string {
    const width = 20;
    const filled = Math.round((pct / 100) * width);
    const bar = "█".repeat(filled) + "░".repeat(width - filled);
    const color = pct >= 70 ? chalk.green : pct >= 50 ? chalk.yellow : chalk.red;
    return `${bar} ${color(`${pct}%`)}`;
}

export const reportCommand = new Command("report")
    .description("Gera relatório de saúde do projeto")
    .action(() => {
        console.log(chalk.bold("\n📊 Relatório de Saúde do Projeto\n"));
        console.log("─".repeat(45));

        // Coverage
        console.log(chalk.bold("\n🧪 Coverage\n"));
        const coverage = getCoverage();
        if (coverage) {
            console.log(`  Lines:      ${coverageBar(coverage.lines)}`);
            console.log(`  Branches:   ${coverageBar(coverage.branches)}`);
            console.log(`  Functions:  ${coverageBar(coverage.functions)}`);
            console.log(`  Statements: ${coverageBar(coverage.statements)}`);

            const allAbove70 = coverage.lines >= 70 && coverage.branches >= 70 &&
                coverage.functions >= 70 && coverage.statements >= 70;
            if (allAbove70) {
                console.log(chalk.green("\n  ✅ Coverage acima do mínimo (70%)"));
            } else {
                console.log(chalk.red("\n  ❌ Coverage abaixo do mínimo (70%)"));
            }
        } else {
            console.log(chalk.yellow("  ⚠️  Nenhum relatório de coverage encontrado."));
            console.log(chalk.dim("     Execute 'npm test' primeiro para gerar."));
        }

        // Arquivos sem teste
        console.log(chalk.bold("\n📁 Cobertura de Testes\n"));
        const { total, missing } = countFilesWithoutTests();
        const covered = total - missing.length;
        const pct = total > 0 ? Math.round((covered / total) * 100) : 0;

        console.log(`  Arquivos testáveis: ${total}`);
        console.log(`  Com teste:          ${chalk.green(String(covered))}`);
        console.log(`  Sem teste:          ${missing.length > 0 ? chalk.red(String(missing.length)) : chalk.green("0")}`);
        console.log(`  Cobertura:          ${coverageBar(pct)}`);

        if (missing.length > 0 && missing.length <= 10) {
            console.log(chalk.dim("\n  Arquivos sem teste:"));
            missing.forEach(f => console.log(chalk.dim(`    - ${f}`)));
        } else if (missing.length > 10) {
            console.log(chalk.dim(`\n  ${missing.length} arquivos sem teste (mostrando 10):`));
            missing.slice(0, 10).forEach(f => console.log(chalk.dim(`    - ${f}`)));
            console.log(chalk.dim(`    ... e mais ${missing.length - 10}`));
        }

        // Lint
        console.log(chalk.bold("\n🔍 Lint\n"));
        const lint = getLintErrors();
        if (lint) {
            if (lint.errors === 0 && lint.warnings === 0) {
                console.log(chalk.green("  ✅ Nenhum problema encontrado!"));
            } else {
                if (lint.errors > 0) {
                    console.log(chalk.red(`  ❌ ${lint.errors} erro(s)`));
                }
                if (lint.warnings > 0) {
                    console.log(chalk.yellow(`  ⚠️  ${lint.warnings} warning(s)`));
                }
            }
        } else {
            console.log(chalk.yellow("  ⚠️  ESLint não configurado ou falhou."));
        }

        console.log("\n" + "─".repeat(45));
        console.log();
    });
