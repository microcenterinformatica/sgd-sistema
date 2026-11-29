/** Ordem fixa das disciplinas da professora da sala nos relatórios (pedido da escola). */
export const DISCIPLINAS_PRINCIPAIS = [
  { chave: "portugues", titulo: "Português" },
  { chave: "matematica", titulo: "Matemática" },
  { chave: "ciencias humanas", titulo: "Ciências Humanas" },
  { chave: "ciencias da natureza", titulo: "Ciências da Natureza" },
];

/** "Ciências da Natureza", "Ciencias da natureza " → "ciencias da natureza". */
export function normalizarNomeDisciplina(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Português, Matemática, C. Humanas, C. Natureza primeiro; as demais depois, em ordem alfabética. */
export function ordenarDisciplinas<T>(itens: T[], nome: (item: T) => string): T[] {
  const posicao = (item: T) => {
    const i = DISCIPLINAS_PRINCIPAIS.findIndex((d) => d.chave === normalizarNomeDisciplina(nome(item)));
    return i === -1 ? DISCIPLINAS_PRINCIPAIS.length : i;
  };
  return [...itens].sort(
    (a, b) => posicao(a) - posicao(b) || normalizarNomeDisciplina(nome(a)).localeCompare(normalizarNomeDisciplina(nome(b)))
  );
}
