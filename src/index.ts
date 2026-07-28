#!/usr/bin/env node
import { config } from "dotenv";
config(); // Carrega as variáveis de ambiente (.env) do diretório atual

import { Command } from "commander";
import { initCommand } from "./commands/init";
import { doctorCommand } from "./commands/doctor";
import { checkCommand } from "./commands/check";
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { aiTestCommand } from "./commands/aiTest";
import { aiReviewCommand } from "./commands/aiReview";
import { aiAskCommand } from "./commands/aiAsk";
import { configCommand } from "./commands/config";
import { preCommitCommand } from "./commands/preCommit";
import { reportCommand } from "./commands/report.js";
import { upgradeCommand } from "./commands/upgrade.js";
import { ragAddCommand } from "./commands/ragAdd.js";
import { ragRemoveCommand } from "./commands/ragRemove.js";
import { ragSearchCommand } from "./commands/ragSearch.js";
import { aiAnalyzeCommand } from "./commands/aiAnalyze.js";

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
program.addCommand(aiAskCommand);
program.addCommand(configCommand);
program.addCommand(preCommitCommand);
program.addCommand(reportCommand);
program.addCommand(upgradeCommand);
program.addCommand(ragAddCommand);
program.addCommand(ragRemoveCommand);
program.addCommand(ragSearchCommand);
program.addCommand(aiAnalyzeCommand);

program.parse();
