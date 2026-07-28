#!/usr/bin/env node
import { Command } from "commander";
import { initCommand } from "./commands/init";
import { doctorCommand } from "./commands/doctor";
import { checkCommand } from "./commands/check";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { aiTestCommand } from "./commands/aiTest";
import { aiReviewCommand } from "./commands/aiReview";
import { embeddingCommand } from "./commands/embedding";
import { compareCommand } from "./commands/compare";
import { configCommand } from "./commands/config";
import { preCommitCommand } from "./commands/preCommit";
import { reportCommand } from "./commands/report";
import { upgradeCommand } from "./commands/upgrade";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const packageJson = JSON.parse(readFileSync(join(__dirname, "../package.json"), "utf-8"));
const program = new Command();

program
    .name("cce")
    .description("CLI oficial da coordenação de CCE")
    .version(packageJson.version);

program.addCommand(initCommand);
program.addCommand(doctorCommand);
program.addCommand(checkCommand);
program.addCommand(aiTestCommand);
program.addCommand(aiReviewCommand);
program.addCommand(embeddingCommand);
program.addCommand(compareCommand);
program.addCommand(configCommand);
program.addCommand(preCommitCommand);
program.addCommand(reportCommand);
program.addCommand(upgradeCommand);

program.parse();
