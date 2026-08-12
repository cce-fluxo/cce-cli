import { Command } from "commander";
import fs from "fs";
import path from "path";
import chalk from "chalk";
import { input, editor } from "@inquirer/prompts";
import {
  FuncionalidadeDoc,
  ResultadoInsercao,
  chunkConteudo,
  garantirIndice,
  insertFuncionalidade
} from "../ai/funcionalidadeService.js";
import { TAGS_FUNCIONALIDADES, tagConhecida } from "../data/funcionalidadesTags.js";

interface DocValidado {
  doc?: FuncionalidadeDoc;
  erros: string[];
  avisos: string[];
}

/**
  Valida um item do JSON e o converte em FuncionalidadeDoc.
  @param bruto - Objeto vindo do arquivo
  @param posicao - Índice no array, usado nas mensagens de erro
 */
function validarDoc(bruto: any, posicao: number): DocValidado {
  const erros: string[] = [];
  const avisos: string[] = [];
  const onde = `item [${posicao}]`;

  if (typeof bruto !== "object" || bruto === null) {
    return { erros: [`${onde}: esperado um objeto JSON.`], avisos };
  }

  const texto = (campo: string): string =>
    typeof bruto[campo] === "string" ? bruto[campo].trim() : "";

  const titulo = texto("titulo");
  const projeto = texto("projeto");
  const notionUrl = texto("notionUrl");
  const conteudo = typeof bruto.conteudo === "string" ? bruto.conteudo : "";

  if (!titulo) erros.push(`${onde}: 'titulo' é obrigatório.`);
  if (!projeto) erros.push(`${onde}: 'projeto' é obrigatório.`);
  if (!notionUrl) {
    erros.push(`${onde}: 'notionUrl' é obrigatório (é o link devolvido na consulta).`);
  } else if (!/^https?:\/\//i.test(notionUrl)) {
    erros.push(`${onde}: 'notionUrl' precisa ser uma URL http(s).`);
  }
  if (conteudo.trim().length < 20) {
    erros.push(`${onde}: 'conteudo' é obrigatório e deve ter no mínimo 20 caracteres.`);
  }

  let tags: string[] = [];
  if (bruto.tags !== undefined) {
    if (!Array.isArray(bruto.tags) || bruto.tags.some((t: any) => typeof t !== "string")) {
      erros.push(`${onde}: 'tags' deve ser um array de strings.`);
    } else {
      tags = bruto.tags.map((t: string) => t.trim()).filter(Boolean);
      const desconhecidas = tags.filter((t) => !tagConhecida(t));
      if (desconhecidas.length > 0) {
        avisos.push(`${onde}: tags novas, ainda não usadas no Notion: ${desconhecidas.join(", ")}`);
      }
    }
  }

  if (erros.length > 0) return { erros, avisos };

  return {
    doc: {
      titulo,
      projeto,
      notionUrl,
      conteudo,
      tags,
      ...(texto("repoFront") ? { repoFront: texto("repoFront") } : {}),
      ...(texto("repoBack") ? { repoBack: texto("repoBack") } : {})
    },
    erros,
    avisos
  };
}

/**
  Lê o arquivo JSON e devolve sempre um array (aceita objeto único ou array).
 */
function lerArquivo(arquivo: string): any[] {
  const caminho = path.resolve(arquivo);

  if (!fs.existsSync(caminho)) {
    throw new Error(`Arquivo não encontrado: ${caminho}`);
  }

  let conteudo: any;
  try {
    conteudo = JSON.parse(fs.readFileSync(caminho, "utf-8"));
  } catch (err) {
    throw new Error(`JSON inválido em ${caminho}: ${err instanceof Error ? err.message : String(err)}`);
  }

  const lista = Array.isArray(conteudo) ? conteudo : [conteudo];
  if (lista.length === 0) throw new Error("O arquivo não contém nenhuma funcionalidade.");
  return lista;
}

/**
  Modo não-interativo: lê o JSON, valida tudo e só então grava.
  Pensado para ser operado por um agente que extraiu as páginas do Notion.
 */
async function executarViaJson(arquivo: string, comoJson: boolean, dryRun: boolean): Promise<void> {
  const log = (msg: string) => {
    if (!comoJson) console.log(msg);
  };

  const lista = lerArquivo(arquivo);

  const validados = lista.map((bruto, i) => validarDoc(bruto, i));
  const erros = validados.flatMap((v) => v.erros);
  const avisos = validados.flatMap((v) => v.avisos);

  if (erros.length > 0) {
    if (comoJson) {
      console.log(JSON.stringify({ ok: false, erros, avisos, resultados: [] }, null, 2));
    } else {
      console.log(chalk.red.bold("\n❌ Validação falhou:\n"));
      erros.forEach((e) => console.log(chalk.red(`   • ${e}`)));
    }
    process.exit(1);
  }

  if (!comoJson) {
    avisos.forEach((a) => console.log(chalk.yellow(`⚠️  ${a}`)));
  }

  const docs = validados.map((v) => v.doc!);

  if (dryRun) {
    const resultados = docs.map((d) => ({
      projeto: d.projeto,
      titulo: d.titulo,
      chunks: chunkConteudo(d.conteudo).length,
      caracteres: d.conteudo.length
    }));

    if (comoJson) {
      console.log(JSON.stringify({ ok: true, dryRun: true, avisos, resultados }, null, 2));
    } else {
      console.log(chalk.cyan.bold(`\n🔍 Simulação (nada foi gravado) — ${docs.length} funcionalidade(s):\n`));
      resultados.forEach((r) =>
        console.log(
          chalk.gray(`   • ${r.projeto} › ${r.titulo} — ${r.caracteres} chars → ${r.chunks} chunk(s)`)
        )
      );
    }
    return;
  }

  log(chalk.cyan(`\n⏳ Gravando ${docs.length} funcionalidade(s) no banco vetorial...\n`));

  await garantirIndice();

  const resultados: ResultadoInsercao[] = [];
  for (const doc of docs) {
    const r = await insertFuncionalidade(doc);
    resultados.push(r);

    log(
      r.ok
        ? chalk.green(`   ✅ ${r.projeto} › ${r.titulo} (${r.chunks} chunk(s))`)
        : chalk.red(`   ❌ ${r.projeto} › ${r.titulo} — ${r.erro}`)
    );
  }

  const falhas = resultados.filter((r) => !r.ok);

  if (comoJson) {
    console.log(
      JSON.stringify(
        {
          ok: falhas.length === 0,
          gravados: resultados.length - falhas.length,
          falhas: falhas.length,
          avisos,
          resultados
        },
        null,
        2
      )
    );
  } else if (falhas.length === 0) {
    console.log(chalk.green.bold(`\n✅ ${resultados.length} funcionalidade(s) gravada(s) com sucesso.`));
  } else {
    console.log(chalk.red.bold(`\n❌ ${falhas.length} de ${resultados.length} falharam.`));
  }

  if (falhas.length > 0) process.exit(1);
}

/**
  Modo interativo, no mesmo estilo do `cce rag:add`.
 */
async function executarInterativo(): Promise<void> {
  console.log(chalk.blue.bold("\n🧩 Adicionar Funcionalidade de Projeto Antigo (CCE)\n"));

  const projeto = await input({
    message: "Qual o projeto onde essa funcionalidade foi feita?",
    validate: (v) => v.trim().length > 2 || "Informe o nome do projeto."
  });

  const titulo = await input({
    message: "Qual o título da funcionalidade?",
    validate: (v) => v.trim().length > 2 || "Informe um título."
  });

  const notionUrl = await input({
    message: "Link da documentação no Notion:",
    validate: (v) => /^https?:\/\//i.test(v.trim()) || "Informe uma URL http(s) válida."
  });

  // Tags são texto livre: o vocabulário do Notion cresce e a lista abaixo é
  // apenas sugestão, para o time não inventar três nomes para a mesma coisa.
  console.log(chalk.gray("\nTags já usadas no Notion (sugestão, você pode criar outras):"));
  console.log(chalk.gray(TAGS_FUNCIONALIDADES.join(" · ")) + "\n");

  const tagsBrutas = await input({
    message: "Tags separadas por vírgula (opcional):"
  });

  const tags = Array.from(
    new Set(
      tagsBrutas
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
    )
  );

  const novas = tags.filter((t) => !tagConhecida(t));
  if (novas.length > 0) {
    console.log(chalk.yellow(`\n⚠️  Tags novas (fora do Notion): ${novas.join(", ")}`));
  }

  const repoFront = await input({ message: "Repositório Front (opcional):" });
  const repoBack = await input({ message: "Repositório Back (opcional):" });

  console.log(chalk.yellow("\n⚠️  Ao apertar ENTER, um editor temporário será aberto."));
  console.log(chalk.yellow("    Cole o conteúdo em Markdown. Salve e feche o arquivo para continuar."));

  const conteudo = await editor({
    message: "Conteúdo da funcionalidade (Markdown):",
    validate: (v) => v.trim().length > 20 || "O conteúdo deve ser detalhado (mínimo de 20 caracteres)."
  });

  console.log(chalk.cyan("\n⏳ Gerando embeddings e gravando no banco vetorial..."));

  await garantirIndice();

  const r = await insertFuncionalidade({
    titulo: titulo.trim(),
    projeto: projeto.trim(),
    notionUrl: notionUrl.trim(),
    tags,
    conteudo,
    ...(repoFront.trim() ? { repoFront: repoFront.trim() } : {}),
    ...(repoBack.trim() ? { repoBack: repoBack.trim() } : {})
  });

  if (r.ok) {
    console.log(chalk.green.bold(`\n✅ "${r.titulo}" (${r.projeto}) gravada em ${r.chunks} chunk(s).`));
  } else {
    console.log(chalk.red.bold(`\n❌ Falha ao gravar "${r.titulo}": ${r.erro}`));
    process.exit(1);
  }
}

export const funcAddCommand = new Command("func:add")
  .alias("funcionalidade:add")
  .description("Adiciona uma funcionalidade de projeto antigo à base vetorial da CCE")
  .option(
    "--from-json <arquivo>",
    "Arquivo JSON com uma funcionalidade ou um array delas (modo não-interativo)"
  )
  .option("--json", "Emite o resultado em JSON, para consumo por agentes e scripts")
  .option("--dry-run", "Valida e informa quantos chunks seriam gerados, sem gravar nada")
  .action(async (options) => {
    try {
      if (options.fromJson) {
        await executarViaJson(options.fromJson, Boolean(options.json), Boolean(options.dryRun));
        return;
      }

      if (options.json || options.dryRun) {
        console.error(chalk.red("❌ --json e --dry-run só fazem sentido junto com --from-json."));
        process.exit(1);
      }

      await executarInterativo();
    } catch (error) {
      if (error instanceof Error && error.name === "ExitPromptError") {
        console.log(chalk.yellow("\nOperação cancelada pelo usuário."));
        process.exit(0);
      }

      const msg = error instanceof Error ? error.message : String(error);
      if (options.json) {
        console.log(JSON.stringify({ ok: false, erros: [msg], resultados: [] }, null, 2));
      } else {
        console.error(chalk.red.bold("\n❌ Erro:"), msg);
      }
      process.exit(1);
    }
  });
