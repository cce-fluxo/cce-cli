import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { loadConfig } from "../config/config.js";

/**
 * Obtém a URL do projeto Supabase a partir de variável de ambiente ou arquivo de configuração.
 * @returns A URL configurada
 * @throws Encerra o processo se a URL não for encontrada
 */
function getSupabaseUrl(): string {
  const config = loadConfig();
  const url = process.env.SUPABASE_URL || config["supabase-url"];

  if (!url) {
    console.error("❌ URL do Supabase não encontrada.");
    console.error("Use uma das opções:");
    console.error("1) export SUPABASE_URL=https://xxxx.supabase.co");
    console.error("2) cce config set supabase-url https://xxxx.supabase.co");
    process.exit(1);
  }

  return url;
}

/**
 * Obtém a chave (publishable/anon) do Supabase a partir de variável de ambiente ou arquivo de configuração.
 * @returns A chave configurada
 * @throws Encerra o processo se a chave não for encontrada
 */
function getSupabaseKey(): string {
  const config = loadConfig();
  const key = process.env.SUPABASE_KEY || config["supabase-key"];

  if (!key) {
    console.error("❌ Chave do Supabase não encontrada.");
    console.error("Use a Publishable key (sb_publishable_...) — NUNCA a service_role.");
    console.error("Use uma das opções:");
    console.error("1) export SUPABASE_KEY=sb_publishable_...");
    console.error("2) cce config set supabase-key sb_publishable_...");
    process.exit(1);
  }

  return key;
}

let clientInstance: SupabaseClient | null = null;

/**
 * Obtém uma instância do cliente Supabase (singleton).
 * A instância é criada apenas na primeira chamada e reutilizada nas próximas.
 * @returns Instância do cliente Supabase
 */
export function getSupabase(): SupabaseClient {
  if (!clientInstance) {
    clientInstance = createClient(getSupabaseUrl(), getSupabaseKey());
  }
  return clientInstance;
}
