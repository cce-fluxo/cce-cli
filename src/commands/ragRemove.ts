import { Command } from "commander";
import { searchCceKnowledge, deleteRagDocument } from "../ai/ragService.js";
import { input, select, confirm } from "@inquirer/prompts";
import chalk from "chalk";

export const ragRemoveCommand = new Command("rag:remove")
  .alias("rag:rm")
  .description("Busca e remove uma diretriz do banco vetorial RAG da CCE")
  .action(async () => {
    try {
      console.log(chalk.blue.bold("\n🗑️  Remover Diretriz RAG da CCE\n"));

      const term = await input({
        message: "Digite o assunto ou título da regra que deseja apagar (para fazermos a busca):",
        validate: (val) => val.trim().length > 2 || "Digite um termo de busca válido (mínimo 3 caracteres)."
      });

      console.log(chalk.cyan("\n⏳ Buscando diretrizes semelhantes no Supabase Storage Vector..."));
      
      // Busca 10 diretrizes, com um limiar bem baixo para trazer mais opções baseadas no assunto
      const results = await searchCceKnowledge(term, 10, 0.1);

      if (results.length === 0) {
        console.log(chalk.yellow("\nNenhuma diretriz encontrada com esse assunto. Tente buscar com outros termos."));
        return;
      }

      console.log(chalk.green(`✅ Encontradas ${results.length} diretrizes correspondentes.\n`));

      const choices = results.map((chunk) => {
        const preview = chunk.content.length > 50 ? chunk.content.substring(0, 50) + "..." : chunk.content;
        return {
          name: `${chunk.title} (Relevância: ${(chunk.similarity * 100).toFixed(1)}%)`,
          value: chunk,
          description: `Conteúdo: ${preview}`
        };
      });

      choices.push({
        name: chalk.yellow("❌ Cancelar remoção"),
        value: null as any,
        description: "Sai sem remover nada"
      });

      const selectedChunk = await select({
        message: "Selecione qual diretriz você quer apagar:",
        choices: choices,
        pageSize: 10
      });

      if (!selectedChunk) {
        console.log(chalk.yellow("\nOperação de remoção cancelada pelo usuário."));
        return;
      }

      const confirmed = await confirm({
        message: `Tem certeza absoluta que deseja DELETAR a diretriz "${chalk.red(selectedChunk.title)}" do RAG?`,
        default: false
      });

      if (!confirmed) {
        console.log(chalk.yellow("\nOperação de remoção cancelada. A diretriz foi mantida."));
        return;
      }

      if (!selectedChunk.key) {
        console.log(chalk.red("\n❌ Erro crítico: A diretriz selecionada não possui uma 'key' válida para deleção."));
        return;
      }

      console.log(chalk.cyan(`\n⏳ Removendo "${selectedChunk.title}" do bucket...`));
      
      const success = await deleteRagDocument(selectedChunk.key);

      if (success) {
        console.log(chalk.green.bold(`\n✅ Diretriz removida com sucesso do banco vetorial RAG!`));
      } else {
        console.log(chalk.red.bold(`\n❌ Falha ao tentar deletar a diretriz. Verifique os logs acima.`));
      }

    } catch (error) {
      if (error instanceof Error && error.name === "ExitPromptError") {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        process.exit(0);
      }
      console.error(chalk.red("\n❌ Ocorreu um erro inesperado:"), error);
    }
  });
