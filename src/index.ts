#!/usr/bin/env node
import { Command } from "commander";
import { initCommand } from "./commands/init";
import { doctorCommand } from "./commands/doctor";
import { checkCommand } from "./commands/check";

const program = new Command();

program
    .name("cce")
    .description("CLI oficial da coordenação de CCE")
    .version("1.0.0");

program.addCommand(initCommand);
program.addCommand(doctorCommand);
program.addCommand(checkCommand);
program.parse();