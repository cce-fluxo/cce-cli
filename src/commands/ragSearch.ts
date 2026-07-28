import { Command } from "commander";
import { searchCceKnowledge, deleteRagDocument, insertRagDocument } from "../ai/ragService.js";
import { input, select, confirm, editor } from "@inquirer/prompts";
import chalk from "chalk";

export const ragSearchCommand = new Command("rag:search")
  .alias("rag:edit")
  .description("Pesquisa, lê e edita as diretrizes do banco vetorial RAG da CCE")
  .action(async () => {
    try {
      console.log(chalk.blue.bold("\n📖 Pesquisa e Edição de Diretrizes RAG (CCE)\n"));

      const term = await input({
        message: "Digite o assunto que deseja buscar no conhecimento da CCE:",
        validate: (val) => val.trim().length > 2 || "Digite um termo válido (mínimo 3 caracteres)."
      });

      console.log(chalk.cyan("\n⏳ Buscando diretrizes no Supabase Storage Vector..."));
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
          description: `Nível ${chunk.level} | Preview: ${preview}`
        };
      });

      choices.push({
        name: chalk.yellow("❌ Voltar / Cancelar"),
        value: null as any,
        description: "Sai da pesquisa sem realizar nenhuma ação"
      });

      const selectedChunk = await select({
        message: "Selecione a diretriz que deseja ler:",
        choices: choices,
        pageSize: 10
      });

      if (!selectedChunk) {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        return;
      }

      // 1. Exibir conteúdo completo
      console.log("\n" + chalk.gray("=".repeat(50)));
      console.log(chalk.cyan.bold(`📌 Título: ${selectedChunk.title}`));
      console.log(chalk.cyan(`⚠️  Nível: ${selectedChunk.level}`));
      console.log(chalk.gray("-".repeat(50)));
      console.log(selectedChunk.content);
      console.log(chalk.gray("=".repeat(50)) + "\n");

      // 2. Perguntar se quer editar
      const wantsToEdit = await confirm({
        message: "Deseja editar esta diretriz?",
        default: false
      });

      if (!wantsToEdit) {
        console.log(chalk.green("\nLeitura finalizada. Nenhuma alteração foi feita."));
        return;
      }

      // 3. Fluxo de Edição
      console.log(chalk.blue.bold("\n📝 Modo de Edição\n"));
      
      const newTitle = await input({
        message: "Título da diretriz:",
        default: selectedChunk.title,
        validate: (val) => val.trim().length > 3 || "O título é muito curto."
      });

      const newLevelStr = await input({
        message: "Nível de criticidade (ex: 1, 2, 3...):",
        default: String(selectedChunk.level),
        validate: (val) => !isNaN(Number(val)) || "O nível deve ser um número."
      });
      const newLevel = Number(newLevelStr);

      console.log(chalk.cyan("\n⚠️  O editor de texto será aberto. O conteúdo atual já estará preenchido."));
      const newContent = await editor({
        message: "Conteúdo da diretriz (Markdown):",
        default: selectedChunk.content,
        validate: (val) => val.trim().length > 10 || "O conteúdo deve ter no mínimo 10 caracteres."
      });

      if (
        newTitle === selectedChunk.title &&
        newLevel === selectedChunk.level &&
        newContent === selectedChunk.content
      ) {
        console.log(chalk.yellow("\nNenhuma alteração detectada. A diretriz foi mantida igual."));
        return;
      }

      console.log(chalk.cyan("\n⏳ Deletando versão antiga e recalculando embeddings para a nova versão..."));

      if (!selectedChunk.key) {
        console.log(chalk.red("\n❌ Erro crítico: Diretriz original sem key válida."));
        return;
      }

      const deleted = await deleteRagDocument(selectedChunk.key);
      if (!deleted) {
        console.log(chalk.red("\n❌ Falha ao deletar a diretriz antiga. A edição foi abortada para evitar duplicatas."));
        return;
      }

      const inserted = await insertRagDocument(newTitle, newLevel, newContent);
      if (inserted) {
        console.log(chalk.green.bold(`\n✅ Diretriz "${newTitle}" atualizada com sucesso no banco vetorial RAG!`));
      } else {
        console.log(chalk.red.bold(`\n❌ Falha ao salvar a diretriz "${newTitle}". Verifique os logs.`));
      }

    } catch (error) {
      if (error instanceof Error && error.name === "ExitPromptError") {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        process.exit(0);
      }
      console.error(chalk.red("\n❌ Ocorreu um erro inesperado:"), error);
    }
  });
