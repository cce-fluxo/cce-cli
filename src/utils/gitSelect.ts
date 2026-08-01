import { execFileSync } from "child_process";
import { select } from "@inquirer/prompts";
import chalk from "chalk";

/** Separadores de controle usados no --format do git log (não aparecem em mensagens de commit). */
const SEP_FIELD = "\x1f";
const SEP_RECORD = "\x1e";

/** Hash da "árvore vazia" do git — usada como base quando o commit não tem pai (commit raiz). */
const EMPTY_TREE = "4b825dc642cb6eb9a060e54bf8d69288fbee4904";

/** Quantos commits carregar nos menus. */
const COMMIT_LIMIT = 60;

export interface CommitInfo {
  /** Hash completo */
  hash: string;
  /** Hash abreviado, para exibição */
  short: string;
  /** Primeira linha da mensagem do commit */
  subject: string;
  /** Corpo da mensagem (descrição), pode ser vazio */
  body: string;
  /** Data formatada dd/mm/aaaa hh:mm */
  date: string;
  /** Autor do commit */
  author: string;
}

export interface DiffSelection {
  /** Rótulo legível da origem escolhida (ex.: "main...feat/rag") */
  label: string;
  /** O diff em formato unified */
  diff: string;
}

/**
 * Executa um comando git com argumentos em array.
 * Usa execFileSync (e não execSync) para não passar pelo shell: evita problemas de
 * aspas no Windows e impede que um nome de branch/ref seja interpretado como comando.
 */
function git(args: string[]): string {
  return execFileSync("git", args, {
    encoding: "utf-8",
    maxBuffer: 50 * 1024 * 1024,
  });
}

/**
 * Verifica se o diretório atual está dentro de um repositório Git.
 * @throws Error com mensagem amigável se não estiver
 */
export function ensureGitRepo(): void {
  try {
    git(["rev-parse", "--is-inside-work-tree"]);
  } catch {
    throw new Error("Esta pasta não é um repositório Git.");
  }
}

/**
 * Lista os commits mais recentes do repositório (do mais novo para o mais antigo).
 * @param limit - quantidade máxima de commits a carregar
 */
export function listCommits(limit: number = COMMIT_LIMIT): CommitInfo[] {
  const format = ["%H", "%h", "%s", "%b", "%ad", "%an"].join(SEP_FIELD) + SEP_RECORD;

  const raw = git([
    "log",
    `--max-count=${limit}`,
    "--date=format:%d/%m/%Y %H:%M",
    `--format=${format}`,
  ]);

  return raw
    .split(SEP_RECORD)
    .map((record) => record.replace(/^\r?\n/, ""))
    .filter((record) => record.trim().length > 0)
    .map((record) => {
      const [hash, short, subject, body, date, author] = record.split(SEP_FIELD);
      return {
        hash,
        short,
        subject: subject ?? "",
        body: (body ?? "").trim(),
        date: date ?? "",
        author: author ?? "",
      };
    });
}

/**
 * Lista as branches disponíveis: locais primeiro, depois as remotas que não têm equivalente local.
 */
export function listBranches(): string[] {
  const local = git(["branch", "--format=%(refname:short)"])
    .split("\n")
    .map((b) => b.trim())
    .filter(Boolean);

  let remote: string[] = [];
  try {
    // Pede o symref junto para descartar refs simbólicas: origin/HEAD vira apenas
    // "origin" no refname:short e, sem esse filtro, apareceria como se fosse uma branch.
    remote = git(["branch", "-r", `--format=%(refname:short)${SEP_FIELD}%(symref)`])
      .split("\n")
      .map((linha) => linha.split(SEP_FIELD))
      .filter(([nome, symref]) => nome?.trim().length > 0 && !symref?.trim())
      .map(([nome]) => nome.trim());
  } catch {
    // repositório sem remoto configurado
  }

  return [...local, ...remote.filter((r) => !local.includes(r))];
}

/**
 * Resolve o pai de um commit. Se for o commit raiz (sem pai), devolve a árvore vazia,
 * o que faz o diff mostrar o commit inteiro como adição.
 */
function parentOf(sha: string): string {
  try {
    return git(["rev-parse", "--verify", `${sha}^`]).trim();
  } catch {
    return EMPTY_TREE;
  }
}

/** Diff acumulado entre duas refs quaisquer. */
function diffBetween(from: string, to: string): string {
  return git(["diff", "--no-color", from, to]);
}

/**
 * Diff do que a branch `head` acrescentou desde que divergiu de `base`.
 * Usa três pontos para ignorar o que a base andou depois da divergência.
 */
export function diffBranches(base: string, head: string): string {
  return git(["diff", "--no-color", `${base}...${head}`]);
}

/** Diff de um commit em relação ao commit anterior. */
export function diffCommit(sha: string): string {
  return diffBetween(parentOf(sha), sha);
}

/**
 * Diff ACUMULADO de um intervalo de commits (do estado anterior ao `initial` até o `final`).
 * Como compara os dois estados finais, trechos alterados mais de uma vez aparecem
 * apenas na versão mais recente — a sobreposição se resolve sozinha.
 */
export function diffCommitRange(initial: string, final: string): string {
  return diffBetween(parentOf(initial), final);
}

/** Opção de cancelamento reutilizada em todos os menus. */
const CANCEL = { name: chalk.yellow("❌ Cancelar"), value: null as any, description: "Sai sem analisar nada" };

/** Monta a linha do menu para um commit, com hash, mensagem, data, autor e descrição. */
function commitChoice(commit: CommitInfo) {
  const descricao = commit.body ? commit.body.split("\n")[0] : "(sem descrição)";
  return {
    name: `${chalk.yellow(commit.short)}  ${commit.subject}`,
    value: commit as CommitInfo | null,
    description: `📅 ${commit.date}   👤 ${commit.author}   📝 ${descricao}`,
  };
}

/** Fluxo: comparar duas branches. */
async function selectBranches(): Promise<DiffSelection | null> {
  const branches = listBranches();

  if (branches.length < 2) {
    throw new Error("É preciso ter pelo menos duas branches para comparar.");
  }

  const base = await select({
    message: "Branch BASE (ponto de partida da comparação):",
    choices: [...branches.map((b) => ({ name: b, value: b as string | null })), CANCEL],
    pageSize: 15,
  });
  if (!base) return null;

  const head = await select({
    message: `Branch a comparar com '${base}':`,
    choices: [
      ...branches.filter((b) => b !== base).map((b) => ({ name: b, value: b as string | null })),
      CANCEL,
    ],
    pageSize: 15,
  });
  if (!head) return null;

  return { label: `${base}...${head}`, diff: diffBranches(base, head) };
}

/** Fluxo: um commit contra o anterior. */
async function selectSingleCommit(): Promise<DiffSelection | null> {
  const commits = listCommits();

  if (commits.length === 0) {
    throw new Error("Nenhum commit encontrado neste repositório.");
  }

  const commit = await select({
    message: "Escolha o commit a analisar:",
    choices: [...commits.map(commitChoice), CANCEL],
    pageSize: 12,
  });
  if (!commit) return null;

  return { label: `${commit.short} — ${commit.subject}`, diff: diffCommit(commit.hash) };
}

/** Fluxo: intervalo de commits, com diff acumulado. */
async function selectCommitRange(): Promise<DiffSelection | null> {
  const commits = listCommits();

  if (commits.length < 2) {
    throw new Error("É preciso ter pelo menos dois commits para analisar um intervalo.");
  }

  const inicial = await select({
    message: "Commit INICIAL (o mais antigo do intervalo):",
    choices: [...commits.map(commitChoice), CANCEL],
    pageSize: 12,
  });
  if (!inicial) return null;

  // A lista vem do mais novo para o mais antigo: tudo que está ABAIXO do inicial
  // é mais antigo que ele e não pode fechar o intervalo — por isso é descartado.
  const indiceInicial = commits.findIndex((c) => c.hash === inicial.hash);
  const posteriores = commits.slice(0, indiceInicial + 1);

  const final = await select({
    message: "Commit FINAL (o mais recente do intervalo):",
    choices: [...posteriores.map(commitChoice), CANCEL],
    pageSize: 12,
  });
  if (!final) return null;

  const indiceFinal = commits.findIndex((c) => c.hash === final.hash);
  const total = indiceInicial - indiceFinal + 1;

  return {
    label: `${inicial.short}..${final.short} (${total} commit${total > 1 ? "s" : ""})`,
    diff: diffCommitRange(inicial.hash, final.hash),
  };
}

/**
 * Abre o menu de seleção de origem do diff e devolve o diff escolhido.
 * @returns a seleção, ou null se o usuário cancelar em qualquer etapa
 */
export async function selectDiffInteractive(): Promise<DiffSelection | null> {
  ensureGitRepo();

  const modo = await select({
    message: "De onde vem o diff que você quer analisar?",
    choices: [
      {
        name: "🌿 Branches",
        value: "branches" as string | null,
        description: "Compara uma branch base com outra branch",
      },
      {
        name: "📌 Commit",
        value: "commit" as string | null,
        description: "Diff de um único commit em relação ao anterior",
      },
      {
        name: "📚 Commits",
        value: "commits" as string | null,
        description: "Diff acumulado entre um commit inicial e um posterior",
      },
      CANCEL,
    ],
  });

  if (!modo) return null;
  if (modo === "branches") return selectBranches();
  if (modo === "commit") return selectSingleCommit();
  return selectCommitRange();
}
