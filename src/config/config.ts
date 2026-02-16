import fs from "fs";
import os from "os";
import path from "path";

const CONFIG_DIR = path.join(os.homedir(), ".cce");
const CONFIG_FILE = path.join(CONFIG_DIR, "config.json");

export function saveConfig(data: any) {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR);
  }

  fs.writeFileSync(CONFIG_FILE, JSON.stringify(data, null, 2));
}

export function loadConfig(): any {
  if (!fs.existsSync(CONFIG_FILE)) {
    return {};
  }

  return JSON.parse(fs.readFileSync(CONFIG_FILE, "utf-8"));
}