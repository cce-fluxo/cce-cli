import chalk from "chalk";

/** Largura padrão quando o terminal não informa o tamanho (ex: saída redirecionada). */
const LARGURA_PADRAO = 78;
const LARGURA_MAXIMA = 100;

/**
  Largura útil do terminal, com folga para a indentação.
 */
function larguraTerminal(): number {
  const colunas = process.stdout.columns ?? LARGURA_PADRAO;
  return Math.min(Math.max(colunas - 4, 40), LARGURA_MAXIMA);
}

/** Remove códigos ANSI para medir a largura real do texto na tela. */
function larguraVisivel(texto: string): number {
  // eslint-disable-next-line no-control-regex
  return texto.replace(/\u001b\[[0-9;]*m/g, "").length;
}

/**
  Aplica negrito, itálico e código inline a uma linha de Markdown.
 */
function estilizarInline(linha: string): string {
  return linha
    .replace(/`([^`]+)`/g, (_, t) => chalk.cyan(t))
    .replace(/\*\*([^*]+)\*\*/g, (_, t) => chalk.bold(t))
    .replace(/(^|\s)\*([^*\s][^*]*)\*(?=\s|[.,;:!?)]|$)/g, (_, antes, t) => `${antes}${chalk.italic(t)}`)
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, texto, url) => `${texto} ${chalk.gray(`(${url})`)}`);
}

/**
  Quebra a linha em várias, respeitando a largura do terminal e mantendo
  a indentação pendurada (continuações alinham sob o texto, não sob o marcador).
 */
function quebrarLinha(texto: string, largura: number, indent: string, indentContinuacao: string): string[] {
  const palavras = texto.split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return [];

  const linhas: string[] = [];
  let atual = indent;
  let primeira = true;

  for (const palavra of palavras) {
    const prefixo = larguraVisivel(atual) > larguraVisivel(primeira ? indent : indentContinuacao) ? " " : "";

    if (larguraVisivel(atual + prefixo + palavra) > largura) {
      linhas.push(atual);
      atual = indentContinuacao + palavra;
      primeira = false;
    } else {
      atual += prefixo + palavra;
    }
  }

  if (atual.trim()) linhas.push(atual);
  return linhas;
}

/**
  Converte o Markdown devolvido pela IA em texto formatado para o terminal:
  títulos destacados, listas com marcadores alinhados, código em ciano e
  quebra de linha na largura da janela.
  @param markdown - Texto em Markdown
  @param indentBase - Espaços aplicados a todas as linhas
 */
export function renderMarkdown(markdown: string, indentBase: string = "  "): string {
  const largura = larguraTerminal();
  const saida: string[] = [];
  let dentroDeCodigo = false;

  for (const bruta of markdown.split("\n")) {
    const linha = bruta.replace(/\s+$/, "");

    // Blocos de código: preserva a formatação original, sem quebrar linha
    if (/^\s*```/.test(linha)) {
      dentroDeCodigo = !dentroDeCodigo;
      continue;
    }
    if (dentroDeCodigo) {
      saida.push(indentBase + chalk.gray(linha));
      continue;
    }

    if (linha.trim().length === 0) {
      // Evita sequências de linhas em branco
      if (saida.length > 0 && saida[saida.length - 1] !== "") saida.push("");
      continue;
    }

    // Títulos (##, ###, ...)
    const titulo = linha.match(/^\s*(#{1,6})\s+(.*)$/);
    if (titulo) {
      if (saida.length > 0 && saida[saida.length - 1] !== "") saida.push("");
      saida.push(indentBase + chalk.bold.white(estilizarInline(titulo[2])));
      continue;
    }

    // Linha horizontal
    if (/^\s*([-*_])\1{2,}\s*$/.test(linha)) {
      saida.push(indentBase + chalk.gray("·".repeat(Math.min(largura - indentBase.length, 40))));
      continue;
    }

    // Lista numerada
    const numerada = linha.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (numerada) {
      const nivel = Math.floor(numerada[1].length / 2);
      const indent = indentBase + "  ".repeat(nivel);
      const marcador = chalk.yellow(`${numerada[2]}.`) + " ";
      saida.push(
        ...quebrarLinha(estilizarInline(numerada[3]), largura, indent + marcador, indent + "   ")
      );
      continue;
    }

    // Lista com marcadores
    const item = linha.match(/^(\s*)[-*+]\s+(.*)$/);
    if (item) {
      const nivel = Math.floor(item[1].length / 2);
      const indent = indentBase + "  ".repeat(nivel);
      const marcador = chalk.yellow("•") + " ";
      saida.push(
        ...quebrarLinha(estilizarInline(item[2]), largura, indent + marcador, indent + "  ")
      );
      continue;
    }

    // Parágrafo comum
    saida.push(...quebrarLinha(estilizarInline(linha.trim()), largura, indentBase, indentBase));
  }

  // Remove linhas em branco nas pontas
  while (saida.length > 0 && saida[0] === "") saida.shift();
  while (saida.length > 0 && saida[saida.length - 1] === "") saida.pop();

  return saida.join("\n");
}

/**
  Título de seção com uma régua abaixo, na largura do terminal.
 */
export function tituloSecao(texto: string): string {
  return chalk.bold(texto) + "\n" + chalk.gray("─".repeat(larguraTerminal()));
}

/**
  Régua simples na largura do terminal.
 */
export function regua(): string {
  return chalk.gray("─".repeat(larguraTerminal()));
}
