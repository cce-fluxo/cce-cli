import fs from "fs";
import { execSync } from "child_process";

export type PackageManager = "npm" | "yarn" | "pnpm";

export function detectPackageManager(): PackageManager {
    const hasYarnLock = fs.existsSync("yarn.lock");
    const hasPnpmLock = fs.existsSync("pnpm-lock.yaml");

    const pm = hasYarnLock ? "yarn" : hasPnpmLock ? "pnpm" : "npm";
    console.log(`📦 Detectado gerenciador de pacotes: ${pm}\n`);
    return pm;
}

export function installDevDeps(pm: PackageManager, packages: string[]): void {
    const pkgList = packages.join(" ");

    const cmd =
        pm === "yarn"
            ? `yarn add -D ${pkgList}`
            : pm === "pnpm"
                ? `pnpm add -D ${pkgList}`
                : `npm install --save-dev ${pkgList}`;

    execSync(cmd, { stdio: "inherit" });
}
