import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { DesempenhoAluno } from "./types";

/** Disciplinas do relatório da turma, nesta ordem. A coluna de faltas vem logo depois de Português. */
const COLUNAS_DISCIPLINAS = [
  { chave: "portugues", titulo: "Português" },
  { chave: "matematica", titulo: "Matemática" },
  { chave: "ciencias humanas", titulo: "Ciências Humanas" },
  { chave: "ciencias da natureza", titulo: "Ciências da Natureza" },
];

export const CABECALHO_RELATORIO_TURMA = [
  "Nº",
  "Aluno",
  "Português",
  "Faltas",
  "Matemática",
  "Ciências Humanas",
  "Ciências da Natureza",
];

/** "Ciências da Natureza", "Ciencias da natureza " → "ciencias da natureza". */
function normalizar(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function formatarNota(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}

/** Uma linha por aluno, com as células já como texto. Disciplina sem nota lançada sai "—". */
export function linhasRelatorioTurma(desempenho: DesempenhoAluno[]): string[][] {
  return desempenho.map((a) => {
    const porNome = new Map(a.disciplinas.map((d) => [normalizar(d.disciplina_nome), d]));
    const notas = COLUNAS_DISCIPLINAS.map(({ chave }) => {
      const d = porNome.get(chave);
      return d && (d.grupos.length > 0 || d.nota_ajustada !== null) ? formatarNota(d.nota_final) : "—";
    });
    return [
      a.numero_chamada !== null ? String(a.numero_chamada) : "",
      a.aluno_nome,
      notas[0],
      String(a.faltas_total),
      ...notas.slice(1),
    ];
  });
}

/** Disciplinas da tabela que não existem com esse nome na escola (avisa na tela em vez de sumir calado). */
export function disciplinasNaoEncontradas(desempenho: DesempenhoAluno[]): string[] {
  const nomes = new Set(desempenho.flatMap((a) => a.disciplinas.map((d) => normalizar(d.disciplina_nome))));
  if (desempenho.length === 0) return [];
  return COLUNAS_DISCIPLINAS.filter(({ chave }) => !nomes.has(chave)).map(({ titulo }) => titulo);
}

export interface DadosRelatorioTurma {
  escola: string;
  turma: string;
  ano: number | null;
  trimestre: number;
}

/** A4 deitado, tabela estilo planilha. */
export function montarPdfRelatorioTurma(linhas: string[][], dados: DadosRelatorioTurma): jsPDF {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
  const largura = doc.internal.pageSize.getWidth();
  const ano = dados.ano ? ` / ${dados.ano}` : "";

  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(100, 116, 139);
  doc.text(dados.escola, 14, 13);
  doc.setFont("helvetica", "bold").setFontSize(14).setTextColor(15, 23, 42);
  doc.text(`Notas e faltas da turma ${dados.turma} – ${dados.trimestre}º trimestre${ano}`, 14, 20);

  autoTable(doc, {
    startY: 25,
    margin: { left: 14, right: 14, bottom: 14 },
    head: [CABECALHO_RELATORIO_TURMA],
    body: linhas,
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: 1.2, textColor: [30, 41, 59], lineColor: [203, 213, 225] },
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: "bold", halign: "center" },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: "center", cellWidth: 12 },
      1: { cellWidth: 90 },
      2: { halign: "center" },
      3: { halign: "center", fillColor: [241, 245, 249] },
      4: { halign: "center" },
      5: { halign: "center" },
      6: { halign: "center" },
    },
  });

  const paginas = doc.getNumberOfPages();
  const emitido = new Date().toLocaleDateString("pt-BR");
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(136, 136, 136);
    doc.text(`Notas arredondadas de 0,5 em 0,5. Faltas: todas as registradas no trimestre. Gerado em ${emitido}`, 14, 203);
    doc.text(`Página ${p} de ${paginas}`, largura - 14, 203, { align: "right" });
  }
  return doc;
}
