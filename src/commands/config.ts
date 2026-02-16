import { Command } from "commander";
import { saveConfig, loadConfig } from "../config/config.js";

export const configCommand = new Command("config")
  .description("Configuração da CLI");

configCommand
  .command("set <key> <value>")
  .action((key, value) => {
    const current = loadConfig();
    current[key] = value;
    saveConfig(current);
    console.log("✅ Configuração salva.");
  });

configCommand
  .command("get <key>")
  .action((key) => {
    const current = loadConfig();
    console.log(current[key] ?? "Não definido");
  });