import { Command } from "commander";
import chalk from "chalk";
import { input, select, editor } from "@inquirer/prompts";
import { insertRagDocument } from "../ai/ragService.js";

export const ragAddCommand = new Command("rag:add")
  .description("Adiciona uma nova diretriz técnica à base de conhecimento RAG da CCE")
  .action(async () => {
    console.log(chalk.blue.bold("\n📘 Assistente de Adição de Diretriz (RAG CCE)\n"));

    try {
      const title = await input({
        message: "Qual o título da nova diretriz técnica?",
        validate: (val) => val.trim().length > 0 || "O título não pode estar vazio."
      });

      const levelStr = await select({
        message: "Qual o nível de criticidade desta diretriz?",
        choices: [
          { name: "Informacional (Baixo)", value: "1", description: "Apenas recomendação ou boa prática" },
          { name: "Atenção (Médio)", value: "2", description: "Padrão recomendado pela CCE, deve ser seguido salvo exceções justificadas" },
          { name: "Crítico (Alto)", value: "3", description: "Obrigatório. O PR deve ser bloqueado se não estiver em conformidade" }
        ]
      });
      const level = parseInt(levelStr, 10);

      console.log(chalk.yellow("\n⚠️  Ao apertar ENTER, um editor temporário será aberto."));
      console.log(chalk.yellow("    Escreva o conteúdo em formato Markdown. Salve e feche o arquivo para continuar."));
      
      const content = await editor({
        message: "Conteúdo da diretriz (Markdown):",
        waitForUseEmptyAnswers: true,
        validate: (val) => val.trim().length > 10 || "O conteúdo deve ser detalhado (mínimo de 10 caracteres)."
      });

      console.log(chalk.cyan("\n⏳ Gerando embeddings e salvando na base de dados (Supabase)..."));

      const success = await insertRagDocument(title, level, content);

      if (success) {
        console.log(chalk.green.bold(`\n✅ Diretriz "${title}" salva com sucesso na base vetorial RAG!`));
      } else {
        console.log(chalk.red.bold(`\n❌ Falha ao salvar a diretriz "${title}". Consulte os logs acima.`));
      }
      
    } catch (error) {
      if (error instanceof Error && error.name === "ExitPromptError") {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        process.exit(0);
      }
      console.error(chalk.red("\n❌ Ocorreu um erro inesperado:"), error);
    }
  });
