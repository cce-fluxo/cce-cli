/**
  Tags já usadas no multi-select "Funcionalidades" do database Projetos no Notion
  (Funcionalidades de projetos antigos).

  Isto é uma SUGESTÃO, não uma restrição: o vocabulário cresce no Notion e nada aqui
  impede o uso de tags novas. Serve para o time reaproveitar o nome que já existe em vez
  de criar variações ("CEP", "cep", "consulta de cep") que atrapalhariam a busca.
  Tags fora da lista são aceitas em todos os modos, apenas com aviso.
 */
export const TAGS_FUNCIONALIDADES = [
  "Acessos diferenciados",
  "Agenda APP",
  "API Google Maps",
  "Api whatsapp",
  "Api youtube",
  "Análise de Requisitos",
  "Armazenamento de Arquivos",
  "Banco de dados offline",
  "Bling",
  "Bluetooth",
  "Carregador com Skeleton",
  "CEP",
  "Chat",
  "Geração de PDFs",
  "Geração de QR Code",
  "Leitura de QR Code",
  "Login social",
  "Mais de uma língua APP",
  "MQTT",
  "Notificação APP",
  "Notificação Push",
  "Pagamento online",
  "React Player",
  "React Query",
  "Relatório financeiro",
  "Responsividade",
  "Tabelas SW",
  "Tema claro e escuro",
  "Trello"
] as const;

/**
  Indica se a tag já é usada no Notion. Usado só para avisar, nunca para bloquear.
 */
export function tagConhecida(tag: string): boolean {
  return (TAGS_FUNCIONALIDADES as readonly string[]).includes(tag);
}
