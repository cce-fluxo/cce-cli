import { Command } from "commander";
import chalk from "chalk";
import { askFuncionalidade } from "../ai/askFuncionalidade.js";
import { regua, renderMarkdown } from "../utils/markdownTerminal.js";

export const funcionalidadeCommand = new Command("funcionalidade")
  .alias("func")
  .description("Pergunta como uma funcionalidade já foi implementada em projetos antigos da CCE")
  .argument("<pergunta>", "Ex: \"como fazer pagamento online com pagbank?\"")
  .option("--json", "Emite o resultado em JSON, para consumo por agentes e scripts")
  .action(async (pergunta: string, options) => {
    const comoJson = Boolean(options.json);

    if (!pergunta || pergunta.trim().length === 0) {
      console.log(
        chalk.yellow('Forneça uma pergunta. Exemplo: cce funcionalidade "como fazer login social?"')
      );
      return;
    }

    if (!comoJson) {
      console.log();
      console.log(chalk.bold.cyan("🧩 FUNCIONALIDADES DE PROJETOS ANTIGOS — CCE"));
      console.log(regua());
      console.log(chalk.gray(`Pergunta: "${pergunta}"`));
      console.log(chalk.gray("Buscando no acervo e resumindo com IA..."));
    }

    try {
      const resultado = await askFuncionalidade(pergunta);

      if (!resultado.documentado) {
        if (comoJson) {
          console.log(JSON.stringify({ ok: true, encontrado: false, ...resultado }, null, 2));
          return;
        }

        console.log();
        console.log(chalk.yellow("Nenhuma funcionalidade documentada responde a essa pergunta."));
        console.log(
          chalk.gray("Ela pode não ter sido documentada no Notion, ou o termo usado é muito diferente.")
        );

        // Mostrar o que a busca trouxe evita a impressão de que a base está vazia
        if (resultado.consultadas.length > 0) {
          console.log();
          console.log(chalk.gray("Mais próximo que encontrei (e descartei):"));
          resultado.consultadas.slice(0, 3).forEach((f) => {
            console.log(
              chalk.gray(`  · ${f.titulo} — ${f.projeto} (${(f.similarity * 100).toFixed(0)}%)`)
            );
          });
        }
        console.log();
        return;
      }

      if (comoJson) {
        console.log(JSON.stringify({ ok: true, encontrado: true, ...resultado }, null, 2));
        return;
      }

      const principal = resultado.fontes[0];

      console.log();
      console.log(chalk.bold.green("PROJETO  ") + chalk.bold.white(resultado.projeto));
      console.log(chalk.bold.green("O QUE    ") + chalk.white(principal.titulo));
      console.log();

      console.log(chalk.bold("COMO FOI FEITO"));
      console.log(regua());
      console.log(renderMarkdown(resultado.resumo));
      console.log(regua());
      console.log();

      console.log(chalk.bold("DOCUMENTAÇÃO"));
      resultado.fontes.forEach((f, i) => {
        const relevancia = chalk.gray(`${(f.similarity * 100).toFixed(0)}%`);
        console.log(`  ${chalk.yellow(`${i + 1}.`)} ${chalk.white(f.titulo)} ${relevancia}`);
        console.log(`     ${chalk.gray(f.projeto)}`);
        console.log(`     ${chalk.cyan(f.notionUrl)}`);
        if (f.repoFront) console.log(`     ${chalk.gray("front: " + f.repoFront)}`);
        if (f.repoBack) console.log(`     ${chalk.gray("back:  " + f.repoBack)}`);
        if (i < resultado.fontes.length - 1) console.log();
      });
      console.log();
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (comoJson) {
        console.log(JSON.stringify({ ok: false, erro: msg }, null, 2));
      } else {
        console.error(chalk.bold.red("❌ Erro ao consultar as funcionalidades:"), msg);
      }
      process.exit(1);
    }
  });
