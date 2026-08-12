import { getModel } from "./geminiClient.js";
import { FuncionalidadeMatch, searchFuncionalidades } from "./funcionalidadeService.js";

/** Quantas funcionalidades a busca oferece à IA para ela escolher. */
const MAX_CANDIDATOS = 4;

export interface FonteFuncionalidade {
  projeto: string;
  titulo: string;
  notionUrl: string;
  repoFront?: string;
  repoBack?: string;
  similarity: number;
}

export interface FuncionalidadeResult {
  pergunta: string;
  /** Falso quando o acervo não cobre a pergunta (busca vazia ou veredito da IA) */
  documentado: boolean;
  /** Resumo gerado pela IA de como a funcionalidade foi feita no projeto */
  resumo: string;
  /** Projeto de referência — o mais relevante da busca */
  projeto: string | null;
  /** Fontes que embasam o resumo. Vazio quando nada foi documentado. */
  fontes: FonteFuncionalidade[];
  /** O que a busca trouxe, mesmo quando descartado — para o usuário entender o "não achei" */
  consultadas: FonteFuncionalidade[];
}

/**
  Marcador que a IA devolve quando a documentação recuperada não responde à pergunta.
  A similaridade sozinha não separa acerto de ruído (uma pergunta fora do acervo
  ainda casa a 40%), então quem lê a documentação é que decide.
 */
const MARCADOR_SEM_DOC = "NAO_DOCUMENTADO";

/** Prefixo da primeira linha em que a IA declara qual funcionalidade embasou o resumo. */
const MARCADOR_FONTE = "FONTE:";

/**
  Monta o bloco de contexto entregue ao Gemini a partir das funcionalidades recuperadas.
 */
function formatarContexto(matches: FuncionalidadeMatch[]): string {
  return matches
    .map(
      (m, i) =>
        `--- FUNCIONALIDADE [${i + 1}] ---\n` +
        `Projeto: ${m.projeto}\n` +
        `Título: ${m.titulo}\n` +
        (m.tags.length > 0 ? `Tags: ${m.tags.join(", ")}\n` : "") +
        (m.repoFront ? `Repositório Front: ${m.repoFront}\n` : "") +
        (m.repoBack ? `Repositório Back: ${m.repoBack}\n` : "") +
        `Documentação:\n${m.conteudo}`
    )
    .join("\n\n");
}

/**
  Separa a linha "FONTE: n, m" do corpo do resumo.
  @param texto - Resposta bruta da IA
  @param total - Quantidade de candidatos oferecidos, para descartar índices inválidos
  @returns Índices (base 0) das funcionalidades usadas e o resumo sem a linha de controle
 */
function extrairFontesDeclaradas(texto: string, total: number): { indices: number[]; resumo: string } {
  const linhas = texto.split("\n");
  const primeira = linhas[0]?.trim() ?? "";

  if (!primeira.toUpperCase().startsWith(MARCADOR_FONTE)) {
    return { indices: [], resumo: texto };
  }

  const indices = Array.from(
    new Set(
      (primeira.slice(MARCADOR_FONTE.length).match(/\d+/g) ?? [])
        .map((n) => parseInt(n, 10) - 1)
        .filter((i) => i >= 0 && i < total)
    )
  );

  return { indices, resumo: linhas.slice(1).join("\n").trim() };
}

/**
  Consulta o acervo de funcionalidades de projetos antigos e resume, com o Gemini,
  como a funcionalidade foi implementada no projeto mais relevante.
  @param pergunta - Pergunta do desenvolvedor sobre como fazer determinada funcionalidade
 */
export async function askFuncionalidade(pergunta: string): Promise<FuncionalidadeResult> {
  if (!pergunta || pergunta.trim().length === 0) {
    throw new Error("Pergunta vazia fornecida.");
  }

  // Todos os candidatos vão para a IA. Filtrar por similaridade aqui descartava a
  // resposta certa: o modelo de embedding erra a ordem com frequência (ex: "abrir
  // conversa no whatsapp" ranqueia o Chat acima da doc que realmente cobre WhatsApp).
  // Quem lê o conteúdo escolhe, e diz qual escolheu.
  const matches = await searchFuncionalidades(pergunta, MAX_CANDIDATOS);

  const paraFonte = (m: FuncionalidadeMatch): FonteFuncionalidade => ({
    projeto: m.projeto,
    titulo: m.titulo,
    notionUrl: m.notionUrl,
    repoFront: m.repoFront,
    repoBack: m.repoBack,
    similarity: m.similarity
  });

  // Nem candidato a busca trouxe: não há o que a IA julgar.
  if (matches.length === 0) {
    return {
      pergunta,
      documentado: false,
      resumo: "",
      projeto: null,
      fontes: [],
      consultadas: []
    };
  }

  const prompt = `
Você é o Assistente de Engenharia da CCE (Computação, Controle e Eletrônica) da Fluxo Consultoria.
Um desenvolvedor quer saber como implementar uma funcionalidade e a coordenação já documentou
como ela foi feita em projetos anteriores. Sua missão é resumir esse conhecimento.

=== DOCUMENTAÇÃO DE PROJETOS ANTERIORES (Notion) ===
${formatarContexto(matches)}
====================================================

=== PERGUNTA DO DESENVOLVEDOR ===
${pergunta}

ANTES DE RESPONDER, DECIDA:
As funcionalidades acima foram recuperadas por similaridade e vêm FORA DE ORDEM — a primeira
não é necessariamente a certa, e algumas podem tratar de outro assunto. Leia todas e decida
quais realmente respondem à pergunta.

- Se NENHUMA responder, escreva APENAS a palavra ${MARCADOR_SEM_DOC}, sem mais nada.
  Não tente ajudar com conhecimento próprio: esta CLI só pode afirmar o que a CCE documentou.
- Se alguma responder, a PRIMEIRA LINHA da sua resposta deve ser exatamente
  "${MARCADOR_FONTE} n", onde n é o número da funcionalidade que você usou (ex: "${MARCADOR_FONTE} 2").
  Se usar mais de uma, liste separadas por vírgula (ex: "${MARCADOR_FONTE} 1, 3"), a mais
  relevante primeiro. Depois pule uma linha e escreva o resumo.

INSTRUÇÕES DE RESPOSTA:
1. NÃO cumprimente, NÃO se apresente e NÃO diga qual é o seu papel. Comece direto pelo conteúdo
   técnico — a primeira frase já deve explicar a implementação.
2. NÃO repita o nome do projeto, o link do Notion nem os repositórios: a CLI já exibe tudo isso
   separadamente, acima e abaixo do seu texto.
3. Resuma objetivamente COMO foi implementada: bibliotecas, serviços externos, variáveis de
   ambiente, etapas de configuração e as decisões técnicas relevantes.
4. Baseie-se exclusivamente na documentação acima. Não invente bibliotecas, endpoints ou passos.
5. Se a documentação estiver incompleta para responder, encerre com uma seção curta dizendo o que falta.
6. Responda em português, em tom direto. Use no máximo 3 níveis de tópicos e evite parágrafos
   longos — a resposta é lida em um terminal.
7. Não inclua blocos de código extensos; cite nomes de funções, arquivos e comandos em texto.

=== RESUMO ===
`;

  try {
    const result = await getModel().generateContent(prompt);
    const response = await result.response;
    const texto = response.text().trim();

    // A IA leu a documentação e concluiu que ela não responde à pergunta
    if (texto.toUpperCase().replace(/[^A-Z_]/g, "").startsWith(MARCADOR_SEM_DOC)) {
      return {
        pergunta,
        documentado: false,
        resumo: "",
        projeto: null,
        fontes: [],
        consultadas: matches.map(paraFonte)
      };
    }

    // A IA declara na primeira linha quais funcionalidades usou; sem isso a CLI
    // exibiria como referência o topo da busca, que pode não ser o que embasou o texto.
    const { indices, resumo } = extrairFontesDeclaradas(texto, matches.length);
    const usadas = indices.length > 0 ? indices.map((i) => matches[i]) : matches;

    return {
      pergunta,
      documentado: true,
      resumo,
      projeto: usadas[0].projeto,
      fontes: usadas.map(paraFonte),
      consultadas: matches.map(paraFonte)
    };
  } catch (error: any) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("429") || msg.includes("Quota exceeded")) {
      throw new Error(
        `Cota da API Key do Gemini excedida.\n` +
          `💡 Para utilizar sua própria API Key do Gemini, execute:\n` +
          `   cce config set api-key SUA_CHAVE_AQUI\n` +
          `   ou: export GEMINI_API_KEY="SUA_CHAVE_AQUI"`
      );
    }
    throw new Error(`Erro ao consultar as funcionalidades com Gemini: ${msg}`);
  }
}
