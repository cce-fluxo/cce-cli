import fs from "fs";
import os from "os";
import path from "path";

const CONFIG_DIR = path.join(os.homedir(), ".cce");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

let configCache: any = null;

export function saveConfig(data: any) {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR);
  }

  fs.writeFileSync(CONFIG_FILE, JSON.stringify(data, null, 2));
  configCache = data; // Atualiza o cache
}

export function loadConfig(): any {
  if (configCache !== null) {
    return configCache;
  }

  if (!fs.existsSync(CONFIG_FILE)) {
    configCache = {};
    return configCache;
  }

  configCache = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
  return configCache;
}
