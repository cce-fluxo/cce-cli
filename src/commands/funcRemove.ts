import { Command } from "commander";
import chalk from "chalk";
import { select, confirm } from "@inquirer/prompts";
import { deleteFuncionalidade, listFuncionalidades } from "../ai/funcionalidadeService.js";

export const funcRemoveCommand = new Command("func:remove")
  .alias("func:rm")
  .description("Remove uma funcionalidade da base vetorial da CCE")
  .action(async () => {
    try {
      console.log(chalk.blue.bold("\n🗑️  Remover Funcionalidade da Base da CCE\n"));
      console.log(chalk.cyan("⏳ Carregando funcionalidades gravadas..."));

      const docs = await listFuncionalidades();

      if (docs.length === 0) {
        console.log(chalk.yellow("\nNenhuma funcionalidade gravada. Nada a remover."));
        return;
      }

      const choices: Array<{ name: string; value: { projeto: string; titulo: string } | null; description?: string }> =
        docs.map((d) => ({
          name: `${d.projeto} › ${d.titulo}`,
          value: { projeto: d.projeto, titulo: d.titulo },
          description: `${d.chunks} chunk(s) | ${d.notionUrl}`
        }));

      choices.push({
        name: chalk.yellow("❌ Cancelar remoção"),
        value: null,
        description: "Sai sem remover nada"
      });

      const selecionada = await select({
        message: "Selecione a funcionalidade que deseja apagar:",
        choices,
        pageSize: 15
      });

      if (!selecionada) {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        return;
      }

      const confirmado = await confirm({
        message: `Apagar "${chalk.red(selecionada.titulo)}" do projeto ${selecionada.projeto}?`,
        default: false
      });

      if (!confirmado) {
        console.log(chalk.yellow("\nOperação cancelada. A funcionalidade foi mantida."));
        return;
      }

      console.log(chalk.cyan("\n⏳ Removendo do banco vetorial..."));
      const apagados = await deleteFuncionalidade(selecionada.projeto, selecionada.titulo);

      if (apagados > 0) {
        console.log(chalk.green.bold(`\n✅ Funcionalidade removida (${apagados} chunk(s) apagados).`));
      } else {
        console.log(chalk.red.bold("\n❌ Nada foi apagado. A funcionalidade pode já ter sido removida."));
      }
    } catch (error) {
      if (error instanceof Error && error.name === "ExitPromptError") {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        process.exit(0);
      }
      console.error(
        chalk.red.bold("\n❌ Erro ao remover funcionalidade:"),
        error instanceof Error ? error.message : String(error)
      );
      process.exit(1);
    }
  });
