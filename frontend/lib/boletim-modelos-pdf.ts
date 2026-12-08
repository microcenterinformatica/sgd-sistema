import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { BoletimAnualAluno } from "./types";

/** Outros formatos de PDF do boletim anual de um aluno (o modelo da escola fica em boletim-final-pdf.ts). */

function formatarData(iso: string | null) {
  if (!iso) return "—";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

export type ModeloBoletim = "final" | "grade" | "detalhado";

export const NOMES_MODELO_BOLETIM: Record<ModeloBoletim, string> = {
  final: "Modelo da escola",
  grade: "Tabela simples",
  detalhado: "Uma disciplina por bloco",
};

export interface CabecalhoBoletim {
  escolaNome: string;
  anoLetivo: number | null;
  matricula: string;
  turma: string;
}

function desenharCabecalhoBoletim(doc: jsPDF, boletim: BoletimAnualAluno, info: CabecalhoBoletim): number {
  doc.setFontSize(15);
  doc.setTextColor(15, 23, 42);
  doc.text(info.escolaNome || "Boletim Escolar", 14, 17);
  doc.setFontSize(11);
  doc.setTextColor(100, 116, 139);
  doc.text(`Boletim Escolar${info.anoLetivo ? ` — Ano letivo ${info.anoLetivo}` : ""}`, 14, 24);

  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  const linha =
    `Aluno: ${boletim.aluno_nome}` +
    (info.matricula ? `   |   Matrícula: ${info.matricula}` : "") +
    `   |   Turma: ${info.turma}`;
  doc.text(linha, 14, 33);
  doc.setDrawColor(203, 213, 225);
  doc.line(14, 37, 196, 37);
  return 44;
}

const ESTILO_CABECALHO_TABELA = {
  fillColor: [30, 41, 59] as [number, number, number],
  textColor: 255,
  fontStyle: "bold" as const,
  halign: "center" as const,
};

export function gerarPdfBoletimGrade(boletim: BoletimAnualAluno, info: CabecalhoBoletim) {
  const doc = new jsPDF();
  const startY = desenharCabecalhoBoletim(doc, boletim, info);

  autoTable(doc, {
    startY,
    head: [
      [
        { content: "Disciplina", rowSpan: 2, styles: { valign: "middle", halign: "left" } },
        { content: "1º Trimestre", colSpan: 2 },
        { content: "2º Trimestre", colSpan: 2 },
        { content: "3º Trimestre", colSpan: 2 },
        { content: "Média Final", rowSpan: 2, styles: { valign: "middle" } },
        { content: "Situação", rowSpan: 2, styles: { valign: "middle" } },
      ],
      ["Nota", "Faltas", "Nota", "Faltas", "Nota", "Faltas"],
    ],
    body: boletim.disciplinas.map((disc) => [
      disc.disciplina_nome,
      ...disc.trimestres.flatMap((t) => [String(t.nota_final), String(t.total_faltas)]),
      String(disc.media_final),
      disc.aprovado ? "Aprovado" : "Reprovado",
    ]),
    theme: "grid",
    headStyles: ESTILO_CABECALHO_TABELA,
    styles: { fontSize: 9, halign: "center", cellPadding: 4, lineColor: [148, 163, 184], lineWidth: 0.3 },
    columnStyles: { 0: { halign: "left", fontStyle: "bold" } },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === "body" && data.column.index === 8) {
        const aprovado = data.cell.raw === "Aprovado";
        data.cell.styles.textColor = aprovado ? [4, 120, 87] : [185, 28, 28];
        data.cell.styles.fontStyle = "bold";
      }
    },
  });

  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  doc.setFontSize(8.5);
  doc.setTextColor(136, 136, 136);
  doc.text(
    `Relatório gerado em ${new Date().toLocaleDateString("pt-BR")}. Nota mínima para aprovação: 6,0.`,
    14,
    finalY
  );

  doc.save(`boletim_${boletim.aluno_nome.replace(/\s+/g, "_")}.pdf`);
}

export function gerarPdfBoletimDetalhado(boletim: BoletimAnualAluno, info: CabecalhoBoletim) {
  const doc = new jsPDF();
  let y = desenharCabecalhoBoletim(doc, boletim, info);

  for (const disc of boletim.disciplinas) {
    if (y > 250) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(disc.disciplina_nome, 14, y);
    y += 4;

    autoTable(doc, {
      startY: y,
      head: [["Trimestre", "Período", "Nota final", "Faltas"]],
      body: disc.trimestres.map((t) => [
        `${t.trimestre}º trimestre`,
        `${formatarData(t.data_inicio)} a ${formatarData(t.data_fim)}`,
        String(t.nota_final),
        String(t.total_faltas),
      ]),
      theme: "grid",
      headStyles: ESTILO_CABECALHO_TABELA,
      styles: { fontSize: 9, cellPadding: 4, lineColor: [148, 163, 184], lineWidth: 0.3 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
    doc.setFontSize(10);
    doc.setTextColor(51, 65, 85);
    doc.text(`Média final: ${disc.media_final} · Faltas no ano: ${disc.total_faltas}`, 14, y);
    const [corR, corG, corB] = disc.aprovado ? [4, 120, 87] : [185, 28, 28];
    doc.setTextColor(corR, corG, corB);
    doc.text(disc.aprovado ? "Aprovado" : "Reprovado", 170, y);
    y += 10;
  }

  doc.save(`boletim_${boletim.aluno_nome.replace(/\s+/g, "_")}.pdf`);
}
