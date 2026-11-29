import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { DesempenhoDisciplina, FaltasPorOrigem } from "./types";

export interface DadosRelatorioPedagogico {
  escola: string;
  turma: string;
  ano: number;
  trimestre: number;
}

export interface FaltasDoTrimestre {
  total: number;
  justificadas: number;
  porOrigem: FaltasPorOrigem[];
}

export interface AlunoRelatorioPedagogico {
  nome: string;
  texto: string;
  desempenho: DesempenhoDisciplina[];
  faltas: FaltasDoTrimestre;
}

const MARGEM = 20;
const LARGURA = 210;
const DIREITA = LARGURA - MARGEM;
const UTIL = DIREITA - MARGEM;
const CENTRO = LARGURA / 2;
const LIMITE_Y = 277;
const CORPO = 11;
const ALTURA_LINHA = 5.6;

type Cor = [number, number, number];
const TITULO: Cor = [15, 23, 42];
const TEXTO: Cor = [30, 41, 59];
const SUAVE: Cor = [100, 116, 139];

/** A fonte padrão do PDF só tem caracteres ocidentais; emojis e afins são retirados. Mantém as quebras de linha. */
function limpar(texto: string): string {
  return texto
    .replace(/\r/g, "")
    .replace(/[^\n\x20-\xFF–—‘’“”•…]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function numero(n: number): string {
  return n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

function plural(n: number, singular: string, pluralTexto: string): string {
  return `${n} ${n === 1 ? singular : pluralTexto}`;
}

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

function finalY(doc: jsPDF): number {
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

/** Garante `altura` mm livres na página; senão abre outra. Devolve o y para continuar. */
function espaco(doc: jsPDF, y: number, altura: number): number {
  if (y + altura <= LIMITE_Y) return y;
  doc.addPage();
  return 22;
}

function tituloSecao(doc: jsPDF, texto: string, y: number): number {
  y = espaco(doc, y, 16);
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...TITULO);
  doc.text(texto, MARGEM, y);
  doc.setDrawColor(203, 213, 225).setLineWidth(0.3);
  doc.line(MARGEM, y + 1.8, DIREITA, y + 1.8);
  return y + 8;
}

function cabecalho(doc: jsPDF, logo: string, dados: DadosRelatorioPedagogico, aluno: string): number {
  doc.addImage(logo, "PNG", CENTRO - 16.85, 12, 33.7, 24, "prefeitura", "FAST");
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...SUAVE);
  doc.text(limpar(dados.escola), CENTRO, 42, { align: "center" });
  doc.setFont("helvetica", "bold").setFontSize(13).setTextColor(...TITULO);
  doc.text(`RELATÓRIO INDIVIDUAL DO ALUNO – ${dados.trimestre}º TRIMESTRE / ${dados.ano}`, CENTRO, 50, {
    align: "center",
  });
  doc.setFontSize(12);
  doc.text(limpar(aluno).toUpperCase(), CENTRO, 57, { align: "center" });
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...SUAVE);
  doc.text(`Turma ${limpar(dados.turma)}`, CENTRO, 62.5, { align: "center" });
  return 72;
}

function detalheGrupo(g: DesempenhoDisciplina["grupos"][number]): string {
  return g.automatica
    ? `conduta automática · ${plural(g.quantidade_ocorrencias, "registro", "registros")}`
    : plural(g.quantidade_atividades, "atividade", "atividades");
}

function quadroDesempenho(doc: jsPDF, todas: DesempenhoDisciplina[], trimestre: number, y: number): number {
  // Disciplina sem nada lançado no sistema (ex: especialista que não usa o SGE) sairia como "Nota 0".
  const desempenho = todas.filter((d) => d.grupos.length > 0 || d.nota_ajustada !== null);
  y = tituloSecao(doc, `DESEMPENHO NO ${trimestre}º TRIMESTRE`, y);
  if (desempenho.length === 0) {
    doc.setFont("helvetica", "italic").setFontSize(10).setTextColor(...SUAVE);
    doc.text("Sem notas lançadas no trimestre.", MARGEM, y);
    return y + 8;
  }

  const corpo: Parameters<typeof autoTable>[1]["body"] = [];
  for (const d of desempenho) {
    const nota =
      d.nota_ajustada !== null
        ? `Nota ${numero(d.nota_final)} (ajustada; calculada ${numero(d.nota_calculada)})`
        : `Nota ${numero(d.nota_final)}`;
    corpo.push([
      {
        content: `${limpar(d.disciplina_nome)}    ${nota}`,
        colSpan: 5,
        styles: { fontStyle: "bold", fillColor: [241, 245, 249], textColor: TITULO },
      },
    ]);
    for (const g of d.grupos) {
      corpo.push([
        limpar(g.categoria),
        numero(g.peso),
        detalheGrupo(g),
        `${g.automatica ? "nota" : "média"} ${numero(g.media)}`,
        `${numero(g.pontos)} pts`,
      ]);
    }
  }

  autoTable(doc, {
    startY: y - 2,
    margin: { left: MARGEM, right: MARGEM, top: 22 },
    head: [["Categoria", "Peso", "Lançamentos", "Média", "Pontos"]],
    body: corpo,
    theme: "grid",
    styles: { font: "helvetica", fontSize: 9, cellPadding: 1.6, textColor: TEXTO, lineColor: [226, 232, 240] },
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      1: { halign: "center", cellWidth: 14 },
      3: { halign: "right", cellWidth: 26 },
      4: { halign: "right", cellWidth: 22 },
    },
  });
  return finalY(doc) + 10;
}

function quantasJustificadas(n: number): string {
  return n === 0 ? "" : ` (${n} ${n === 1 ? "justificada" : "justificadas"})`;
}

/** Faltas do aluno no trimestre: total e de onde vieram (chamada diária ou aula de especialista). */
function quadroFaltas(doc: jsPDF, faltas: FaltasDoTrimestre, trimestre: number, y: number): number {
  const detalhar = faltas.porOrigem.length > 1;
  y = tituloSecao(doc, `FALTAS NO ${trimestre}º TRIMESTRE`, y);
  y = espaco(doc, y, 8 + (detalhar ? faltas.porOrigem.length * 5.5 : 0));
  doc.setFontSize(CORPO).setTextColor(...TEXTO);
  if (faltas.total === 0) {
    doc.setFont("helvetica", "normal");
    doc.text("Nenhuma falta registrada no trimestre.", MARGEM, y);
    return y + 12;
  }
  doc.setFont("helvetica", "bold");
  doc.text(`Total: ${plural(faltas.total, "falta", "faltas")}${quantasJustificadas(faltas.justificadas)}`, MARGEM, y);
  y += 6;
  if (detalhar) {
    doc.setFont("helvetica", "normal").setFontSize(10);
    for (const o of faltas.porOrigem) {
      doc.text(`• ${limpar(o.origem)}: ${o.total}${quantasJustificadas(o.justificadas)}`, MARGEM + 3, y);
      y += 5.5;
    }
  }
  return y + 6;
}

/** Texto da professora: parágrafos justificados, quebrando página quando precisa. */
function textoProfessora(doc: jsPDF, texto: string, y: number): number {
  y = tituloSecao(doc, "OBSERVAÇÕES PEDAGÓGICAS", y);
  doc.setFont("helvetica", "normal").setFontSize(CORPO).setTextColor(...TEXTO);
  const paragrafos = limpar(texto)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const paragrafo of paragrafos) {
    const linhas: string[] = doc.splitTextToSize(paragrafo, UTIL);
    linhas.forEach((linha, i) => {
      if (y + ALTURA_LINHA > LIMITE_Y) {
        doc.addPage();
        y = 22;
        doc.setFont("helvetica", "normal").setFontSize(CORPO).setTextColor(...TEXTO);
      }
      const ultima = i === linhas.length - 1;
      doc.text(linha, MARGEM, y, ultima ? {} : { align: "justify", maxWidth: UTIL });
      y += ALTURA_LINHA;
    });
    y += 2.5;
  }
  return y + 4;
}

/** Linhas de assinatura em branco, sempre juntas na mesma página. */
function assinaturas(doc: jsPDF, y: number): number {
  y = espaco(doc, y + 8, 40);
  doc.setDrawColor(148, 163, 184).setLineWidth(0.25);
  doc.setFont("helvetica", "normal").setFontSize(10).setTextColor(...TEXTO);
  for (const rotulo of ["Assinatura do responsável", "Assinatura da professora", "Assinatura da equipe gestora"]) {
    doc.text(`${rotulo}:`, MARGEM, y);
    doc.line(MARGEM + 52, y + 0.5, DIREITA, y + 0.5);
    y += 13;
  }
  return y;
}

/** Numeração própria por aluno: cada relatório recomeça na página 1. */
function rodape(doc: jsPDF, primeira: number, identificacao: string) {
  const ultima = doc.getNumberOfPages();
  const emitido = new Date().toLocaleDateString("pt-BR");
  for (let p = primeira; p <= ultima; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(136, 136, 136);
    doc.text(`${identificacao} · Gerado em ${emitido}`, MARGEM, 289);
    doc.text(`Página ${p - primeira + 1} de ${ultima - primeira + 1}`, DIREITA, 289, { align: "right" });
  }
}

/** Um PDF A4 com o relatório de cada aluno começando em página nova. */
export async function gerarPdfRelatorioPedagogico(
  alunos: AlunoRelatorioPedagogico[],
  dados: DadosRelatorioPedagogico,
  nomeArquivo: string
) {
  const logo = await carregarDataUrl("/logo-prefeitura-mococa.png");
  montarPdfRelatorioPedagogico(alunos, dados, logo).save(`${nomeArquivo.replace(/\s+/g, "_")}.pdf`);
}

export function montarPdfRelatorioPedagogico(
  alunos: AlunoRelatorioPedagogico[],
  dados: DadosRelatorioPedagogico,
  logo: string
): jsPDF {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });

  alunos.forEach((aluno, i) => {
    if (i > 0) doc.addPage();
    const primeira = doc.getNumberOfPages();
    let y = cabecalho(doc, logo, dados, aluno.nome);
    y = quadroDesempenho(doc, aluno.desempenho, dados.trimestre, y);
    y = quadroFaltas(doc, aluno.faltas, dados.trimestre, y);
    y = textoProfessora(doc, aluno.texto, y);
    assinaturas(doc, y);
    rodape(doc, primeira, `${limpar(aluno.nome)} · ${dados.trimestre}º trimestre/${dados.ano}`);
  });

  return doc;
}
