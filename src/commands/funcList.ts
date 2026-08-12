import { Command } from "commander";
import chalk from "chalk";
import { listFuncionalidades } from "../ai/funcionalidadeService.js";

export const funcListCommand = new Command("func:list")
  .alias("funcionalidade:list")
  .description("Lista as funcionalidades já gravadas na base vetorial da CCE")
  .option("--json", "Emite a lista em JSON, para auditoria por agentes e scripts")
  .action(async (options) => {
    const comoJson = Boolean(options.json);

    try {
      const docs = await listFuncionalidades();

      if (comoJson) {
        console.log(JSON.stringify({ ok: true, total: docs.length, funcionalidades: docs }, null, 2));
        return;
      }

      if (docs.length === 0) {
        console.log(chalk.yellow("\nNenhuma funcionalidade gravada ainda. Use `cce func:add`."));
        return;
      }

      console.log(chalk.blue.bold(`\n🧩 ${docs.length} funcionalidade(s) na base:\n`));

      let projetoAtual = "";
      for (const d of docs) {
        if (d.projeto !== projetoAtual) {
          projetoAtual = d.projeto;
          console.log(chalk.cyan.bold(`\n  ${projetoAtual}`));
        }
        console.log(chalk.white(`    • ${d.titulo}`) + chalk.gray(` (${d.chunks} chunk(s))`));
        if (d.tags.length > 0) console.log(chalk.gray(`      ${d.tags.join(", ")}`));
        console.log(chalk.gray(`      🔗 ${d.notionUrl}`));
      }
      console.log();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (comoJson) {
        console.log(JSON.stringify({ ok: false, erro: msg }, null, 2));
      } else {
        console.error(chalk.red.bold("\n❌ Erro ao listar funcionalidades:"), msg);
      }
      process.exit(1);
    }
  });
