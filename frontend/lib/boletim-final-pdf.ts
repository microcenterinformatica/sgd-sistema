import jsPDF from "jspdf";
import autoTable, { CellDef, RowInput } from "jspdf-autotable";
import { ordenarDisciplinas } from "./ordem-disciplinas";
import { BoletimAnualAluno, BoletimDisciplinaAnual, BoletimTrimestre } from "./types";

/** Boletim final do ano: uma folha A4 por aluno, no formato do boletim que a escola fazia no Excel. */

export interface DadosBoletimFinal {
  escolaNome: string;
  anoLetivo: number | null;
  turma: string;
}

const MARGEM = 16;
const LARGURA = 210;
const DIREITA = LARGURA - MARGEM;
const UTIL = DIREITA - MARGEM;
const NOTA_MINIMA = 6;

type Cor = [number, number, number];
const TITULO: Cor = [15, 23, 42];
const TEXTO: Cor = [30, 41, 59];
const SUAVE: Cor = [100, 116, 139];
const VERDE: Cor = [4, 120, 87];
const VERMELHO: Cor = [185, 28, 28];
const FUNDO_CABECALHO: Cor = [30, 41, 59];
const FUNDO_FINAL: Cor = [226, 232, 240];

async function carregarDataUrl(url: string): Promise<string> {
  const resposta = await fetch(url);
  if (!resposta.ok) throw new Error(`Não foi possível carregar ${url}`);
  const blob = await resposta.blob();
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(leitor.result as string);
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(blob);
  });
}

/** A fonte padrão do PDF só tem caracteres ocidentais. */
function limpar(texto: string): string {
  return texto.replace(/[^\x20-\xFF–—‘’“”•…]/g, "").replace(/\s+/g, " ").trim();
}

function nota(n: number): string {
  return n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}

/** Trimestre sem nenhuma nota lançada (nem ajuste) sai como "—", e não como 0. */
function semNota(t: BoletimTrimestre): boolean {
  return t.peso_total === 0 && t.nota_ajustada === null;
}

function disciplinaSemNotas(d: BoletimDisciplinaAnual): boolean {
  return d.trimestres.every(semNota);
}

/** "5A", "5º ano A" → 5. */
function anoDaTurma(turma: string): number | null {
  const m = turma.match(/(\d+)/);
  const n = m ? Number(m[1]) : NaN;
  return n >= 1 && n <= 9 ? n : null;
}

function serieSeguinte(ano: number | null): string | null {
  if (ano === null) return null;
  return ano === 9 ? "1ª série do Ensino Médio" : `${ano + 1}º ano do Ensino Fundamental`;
}

/** Português, Matemática, C. Humanas, C. Natureza primeiro; as demais em ordem alfabética. */
function ordenar(disciplinas: BoletimDisciplinaAnual[]): BoletimDisciplinaAnual[] {
  return ordenarDisciplinas(disciplinas, (d) => d.disciplina_nome);
}

/** Professor(a) da sala: o de Português/Matemática/..., ou o primeiro que aparecer. */
function professoraDaSala(disciplinas: BoletimDisciplinaAnual[]): string | null {
  return disciplinas.find((d) => d.professor_nome)?.professor_nome ?? null;
}

function cabecalho(doc: jsPDF, logo: string | null, boletim: BoletimAnualAluno, dados: DadosBoletimFinal, ano: number): number {
  let x = MARGEM;
  if (logo) {
    doc.addImage(logo, "PNG", MARGEM, 10, 26.6, 19, "logo", "FAST");
    x = MARGEM + 31;
  }
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...SUAVE);
  doc.text(limpar(dados.escolaNome || "Boletim escolar"), x, 15);
  const anoTurma = anoDaTurma(dados.turma);
  const serie = anoTurma ? `${anoTurma}º ANO DO ENSINO FUNDAMENTAL – ` : "";
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...TITULO);
  doc.text("BOLETIM FINAL", x, 22);
  doc.setFont("helvetica", "normal").setFontSize(9.5).setTextColor(...TEXTO);
  doc.text(`${serie}ANO LETIVO ${ano}`, x, 27.5);
  doc.setDrawColor(148, 163, 184).setLineWidth(0.4);
  doc.line(MARGEM, 33, DIREITA, 33);

  // Identificação em duas linhas, rótulo suave e valor em destaque.
  const campo = (rotulo: string, valor: string, cx: number, cy: number) => {
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(...SUAVE);
    doc.text(rotulo, cx, cy);
    doc.setFont("helvetica", "bold").setFontSize(10.5).setTextColor(...TITULO);
    doc.text(limpar(valor) || "—", cx, cy + 5);
  };
  campo("Aluno(a)", boletim.aluno_nome.toUpperCase(), MARGEM, 40);
  campo("Matrícula", boletim.matricula ?? "", MARGEM + 120, 40);
  campo("Turma", dados.turma, MARGEM + 155, 40);
  campo("Professor(a)", professoraDaSala(ordenar(boletim.disciplinas)) ?? "", MARGEM, 52);
  return 63;
}

function tabelaNotas(doc: jsPDF, disciplinas: BoletimDisciplinaAnual[], y: number): number {
  const corpo: RowInput[] = [];
  // Faltas sempre na linha de cada disciplina (sem mesclar), como a escola pediu.
  for (const d of disciplinas) {
    const vazia = disciplinaSemNotas(d);
    const linha: CellDef[] = [{ content: limpar(d.disciplina_nome) }];
    for (const t of d.trimestres) {
      linha.push({ content: semNota(t) ? "—" : nota(t.nota_final) }, { content: String(t.total_faltas) });
    }
    linha.push(
      { content: vazia ? "—" : nota(d.media_final), styles: { fontStyle: "bold", fillColor: FUNDO_FINAL } },
      { content: String(d.total_faltas), styles: { fillColor: FUNDO_FINAL } }
    );
    linha.push({
      content: vazia ? "—" : d.aprovado ? "Aprovado" : "Abaixo da média",
      styles: { textColor: vazia ? SUAVE : d.aprovado ? VERDE : VERMELHO, fontStyle: "bold" },
    });
    corpo.push(linha);
  }

  autoTable(doc, {
    startY: y,
    margin: { left: MARGEM, right: MARGEM },
    head: [
      [
        { content: "Disciplina", rowSpan: 2, styles: { valign: "middle", halign: "left" } },
        { content: "1º Trimestre", colSpan: 2 },
        { content: "2º Trimestre", colSpan: 2 },
        { content: "3º Trimestre", colSpan: 2 },
        { content: "Resultado final", colSpan: 2 },
        { content: "Situação", rowSpan: 2, styles: { valign: "middle" } },
      ],
      ["Nota", "Faltas", "Nota", "Faltas", "Nota", "Faltas", "Média", "Faltas"],
    ],
    body: corpo,
    theme: "grid",
    headStyles: { fillColor: FUNDO_CABECALHO, textColor: 255, fontStyle: "bold", halign: "center", fontSize: 8.5 },
    styles: {
      font: "helvetica",
      fontSize: 9.5,
      halign: "center",
      valign: "middle",
      cellPadding: { top: 2.6, bottom: 2.6, left: 2, right: 2 },
      lineColor: [148, 163, 184],
      lineWidth: 0.25,
      textColor: TEXTO,
    },
    columnStyles: {
      0: { halign: "left", fontStyle: "bold", cellWidth: 44 },
      9: { cellWidth: 29 },
    },
    didParseCell: (data) => {
      // Notas e médias abaixo de 6,0 em vermelho.
      if (data.section !== "body") return;
      const texto = String(data.cell.raw && typeof data.cell.raw === "object" ? (data.cell.raw as CellDef).content : data.cell.raw);
      const ehNota = [1, 3, 5, 7].includes(data.column.index);
      if (!ehNota || texto === "—") return;
      const valor = Number(texto.replace(",", "."));
      if (!Number.isNaN(valor) && valor < NOTA_MINIMA) {
        data.cell.styles.textColor = VERMELHO;
        data.cell.styles.fontStyle = "bold";
      }
    },
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

function caixa(doc: jsPDF, y: number, altura: number, titulo: string): number {
  doc.setDrawColor(203, 213, 225).setLineWidth(0.3).setFillColor(248, 250, 252);
  doc.roundedRect(MARGEM, y, UTIL, altura, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(...SUAVE);
  doc.text(titulo, MARGEM + 4, y + 5.5);
  return y + 11.5;
}

function resultadoFinal(doc: jsPDF, boletim: BoletimAnualAluno, dados: DadosBoletimFinal, ano: number, y: number): number {
  const comNotas = boletim.disciplinas.filter((d) => !disciplinaSemNotas(d));
  const abaixo = ordenar(comNotas.filter((d) => !d.aprovado));
  const promovido = comNotas.length > 0 && abaixo.length === 0;
  const seguinte = serieSeguinte(anoDaTurma(dados.turma));

  const altura = abaixo.length > 0 ? 27 : 22;
  const yTexto = caixa(doc, y, altura, "RESULTADO FINAL");
  doc.setFont("helvetica", "bold").setFontSize(12);
  if (promovido) {
    doc.setTextColor(...VERDE).text("PROMOVIDO(A)", MARGEM + 4, yTexto + 0.5);
  } else {
    doc.setTextColor(...TITULO).text("A DEFINIR PELO CONSELHO DE CLASSE", MARGEM + 4, yTexto + 0.5);
  }

  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...TEXTO);
  const frase =
    promovido && seguinte
      ? `O(a) aluno(a) está apto(a) a frequentar o ${seguinte} no ano de ${ano + 1}.`
      : `O(a) aluno(a) está apto(a) a frequentar o ______________________________ no ano de ${ano + 1}.`;
  doc.text(frase, MARGEM + 4, yTexto + 6.5);
  if (abaixo.length > 0) {
    doc.setFontSize(8.5).setTextColor(...VERMELHO);
    const lista = abaixo.map((d) => `${limpar(d.disciplina_nome)} (${nota(d.media_final)})`).join(", ");
    doc.text(doc.splitTextToSize(`Média abaixo de 6,0 em: ${lista}`, UTIL - 8)[0] as string, MARGEM + 4, yTexto + 12);
  }
  return y + altura + 5;
}

function assinaturas(doc: jsPDF, y: number) {
  const yLinha = Math.max(y + 22, 250);
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(...TEXTO);
  doc.text("Data: ____/____/________", MARGEM, yLinha - 14);
  const vao = 8;
  const largura = (UTIL - 2 * vao) / 3;
  doc.setDrawColor(100, 116, 139).setLineWidth(0.3);
  ["Professor(a)", "Direção", "Responsável"].forEach((rotulo, i) => {
    const x = MARGEM + i * (largura + vao);
    doc.line(x, yLinha, x + largura, yLinha);
    doc.text(rotulo, x + largura / 2, yLinha + 4.5, { align: "center" });
  });
}

function rodape(doc: jsPDF, dados: DadosBoletimFinal) {
  doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(136, 136, 136);
  doc.text(
    `Média mínima para aprovação: 6,0. Notas arredondadas de 0,5 em 0,5. Gerado pelo SGE em ${new Date().toLocaleDateString("pt-BR")}.`,
    MARGEM,
    289
  );
  doc.text(limpar(`Turma ${dados.turma}`), DIREITA, 289, { align: "right" });
}

export function montarPdfBoletimFinal(
  boletins: BoletimAnualAluno[],
  dados: DadosBoletimFinal,
  logo: string | null
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const ano = dados.anoLetivo ?? new Date().getFullYear();
  boletins.forEach((boletim, i) => {
    if (i > 0) doc.addPage();
    let y = cabecalho(doc, logo, boletim, dados, ano);
    if (boletim.disciplinas.length === 0) {
      doc.setFont("helvetica", "italic").setFontSize(10).setTextColor(...SUAVE);
      doc.text("Nenhuma disciplina atribuída a esta turma.", MARGEM, y + 4);
      y += 12;
    } else {
      y = tabelaNotas(doc, ordenar(boletim.disciplinas), y) + 6;
    }
    y = resultadoFinal(doc, boletim, dados, ano, y);
    assinaturas(doc, y);
    rodape(doc, dados);
  });
  return doc;
}

export async function gerarPdfBoletimFinal(
  boletins: BoletimAnualAluno[],
  dados: DadosBoletimFinal,
  nomeArquivo: string
) {
  // Sem logo o boletim sai do mesmo jeito, só sem a imagem no cabeçalho.
  const logo = await carregarDataUrl("/logo-prefeitura-mococa.png").catch(() => null);
  montarPdfBoletimFinal(boletins, dados, logo).save(`${nomeArquivo.replace(/\s+/g, "_")}.pdf`);
}
