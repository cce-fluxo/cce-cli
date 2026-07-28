import { Command } from "commander";
import { saveConfig, loadConfig } from "../config/config.js";

export const configCommand = new Command("config")
  .description("Configuração da CLI")
  .argument("[key]", "Chave de configuração")
  .argument("[value]", "Valor da chave de configuração")
  .action((key, value) => {
    if (key && value) {
      const current = loadConfig();
      current[key] = value;
      saveConfig(current);
      console.log(`✅ Configuração '${key}' salva com sucesso.`);
    } else if (key) {
      const current = loadConfig();
      console.log(current[key] ?? "Não definido");
    } else {
      console.log("Uso:");
      console.log("  cce config set <key> <value>");
      console.log("  cce config <key> <value>");
      console.log("  cce config get <key>");
    }
  });

configCommand
  .command("set <key> <value>")
  .description("Define uma chave de configuração")
  .action((key, value) => {
    const current = loadConfig();
    current[key] = value;
    saveConfig(current);
    console.log(`✅ Configuração '${key}' salva com sucesso.`);
  });

configCommand
  .command("get <key>")
  .description("Exibe uma chave de configuração")
  .action((key) => {
    const current = loadConfig();
    console.log(current[key] ?? "Não definido");
  });