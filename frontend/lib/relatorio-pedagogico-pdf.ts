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


const MARGEM = 18;
const LARGURA = 210;
const DIREITA = LARGURA - MARGEM;
const UTIL = DIREITA - MARGEM;
const LIMITE_Y = 282;
const TOPO_CONTINUACAO = 16;

/** Tamanhos de letra e espaçamentos. O PDF tenta do maior para o menor até o relatório caber em uma folha. */
interface Escala {
  corpo: number;
  linha: number;
  paragrafo: number;
  tabela: number;
  respiro: number;
}

const ESCALAS: Escala[] = [
  { corpo: 10.5, linha: 5.0, paragrafo: 2, tabela: 8, respiro: 0.9 },
  { corpo: 10, linha: 4.7, paragrafo: 1.8, tabela: 7.5, respiro: 0.7 },
  { corpo: 9.5, linha: 4.4, paragrafo: 1.6, tabela: 7.5, respiro: 0.6 },
  // Menor tamanho aceito; texto maior que isso vai para a segunda folha.
  { corpo: 9, linha: 4.1, paragrafo: 1.5, tabela: 7, respiro: 0.5 },
];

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
  return TOPO_CONTINUACAO;
}

function linhaSecao(doc: jsPDF, y: number) {
  doc.setDrawColor(203, 213, 225).setLineWidth(0.3);
  doc.line(MARGEM, y + 1.4, DIREITA, y + 1.4);
}

function tituloSecao(doc: jsPDF, texto: string, y: number): number {
  y = espaco(doc, y, 12);
  doc.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(...TITULO);
  doc.text(texto, MARGEM, y);
  linhaSecao(doc, y);
  return y + 5.5;
}

/** Logo à esquerda e identificação ao lado, para sobrar espaço para o texto. */
function cabecalho(doc: jsPDF, logo: string, dados: DadosRelatorioPedagogico, aluno: string): number {
  doc.addImage(logo, "PNG", MARGEM, 9, 23.9, 17, "prefeitura", "FAST");
  const x = MARGEM + 28;
  doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...SUAVE);
  doc.text(limpar(dados.escola), x, 13.5);
  doc.setFont("helvetica", "bold").setFontSize(11).setTextColor(...TITULO);
  doc.text(`RELATÓRIO INDIVIDUAL DO ALUNO – ${dados.trimestre}º TRIMESTRE / ${dados.ano}`, x, 19.5);
  const nome = limpar(aluno).toUpperCase();
  doc.setFontSize(10);
  doc.text(nome, x, 25);
  doc.setFont("helvetica", "normal").setTextColor(...SUAVE);
  doc.text(`  ·  Turma ${limpar(dados.turma)}`, x + doc.getTextWidth(nome), 25);
  doc.setDrawColor(148, 163, 184).setLineWidth(0.4);
  doc.line(MARGEM, 29.5, DIREITA, 29.5);
  return 36;
}

function detalheGrupo(g: DesempenhoDisciplina["grupos"][number]): string {
  return g.automatica
    ? `conduta automática · ${plural(g.quantidade_ocorrencias, "registro", "registros")}`
    : plural(g.quantidade_atividades, "atividade", "atividades");
}

function quadroDesempenho(doc: jsPDF, todas: DesempenhoDisciplina[], trimestre: number, y: number, e: Escala): number {
  // Disciplina sem nada lançado no sistema (ex: especialista que não usa o SGE) sairia como "Nota 0".
  const desempenho = todas.filter((d) => d.grupos.length > 0 || d.nota_ajustada !== null);
  y = tituloSecao(doc, `DESEMPENHO NO ${trimestre}º TRIMESTRE`, y);
  if (desempenho.length === 0) {
    doc.setFont("helvetica", "italic").setFontSize(e.corpo).setTextColor(...SUAVE);
    doc.text("Sem notas lançadas no trimestre.", MARGEM, y + 1);
    return y + 8;
  }

  const corpo: Parameters<typeof autoTable>[1]["body"] = [];
  for (const d of desempenho) {
    const nota =
      d.nota_ajustada !== null
        ? `Nota ${numero(d.nota_final)} (ajustada; calculada ${numero(d.nota_calculada)})`
        : d.nota_final !== d.nota_calculada
          ? `Nota ${numero(d.nota_final)} (calculada ${numero(d.nota_calculada)})`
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
    startY: y - 1,
    margin: { left: MARGEM, right: MARGEM, top: TOPO_CONTINUACAO, bottom: 297 - LIMITE_Y },
    head: [["Categoria", "Peso", "Lançamentos", "Média", "Pontos"]],
    body: corpo,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: e.tabela,
      cellPadding: { top: e.respiro, bottom: e.respiro, left: 1.5, right: 1.5 },
      textColor: TEXTO,
      lineColor: [226, 232, 240],
    },
    headStyles: { fillColor: [51, 65, 85], textColor: 255, fontStyle: "bold" },
    columnStyles: {
      1: { halign: "center", cellWidth: 12 },
      3: { halign: "right", cellWidth: 24 },
      4: { halign: "right", cellWidth: 20 },
    },
  });
  return finalY(doc) + 7;
}

function quantasJustificadas(n: number): string {
  return n === 0 ? "" : ` (${n} ${n === 1 ? "justificada" : "justificadas"})`;
}

/** Faltas do aluno no trimestre numa linha só: total e, se houver mais de uma origem, o detalhe. */
function linhaFaltas(doc: jsPDF, faltas: FaltasDoTrimestre, trimestre: number, y: number, e: Escala): number {
  y = espaco(doc, y, 10);
  const rotulo = `FALTAS NO ${trimestre}º TRIMESTRE: `;
  let valor = "nenhuma falta registrada";
  if (faltas.total > 0) {
    valor = `${plural(faltas.total, "falta", "faltas")}${quantasJustificadas(faltas.justificadas)}`;
    if (faltas.porOrigem.length > 1) {
      valor += `  —  ${faltas.porOrigem.map((o) => `${limpar(o.origem)}: ${o.total}`).join(" · ")}`;
    }
  }
  doc.setFont("helvetica", "bold").setFontSize(9.5).setTextColor(...TITULO);
  doc.text(rotulo, MARGEM, y);
  const largura = doc.getTextWidth(rotulo) + 1.5;
  doc.setFont("helvetica", "normal").setFontSize(e.corpo).setTextColor(...TEXTO);
  doc.text(valor, MARGEM + largura, y);
  linhaSecao(doc, y);
  return y + 9;
}

/** Espalha as palavras da linha até a margem direita (o align "justify" do jsPDF não faz isso linha a linha). */
function justificar(doc: jsPDF, linha: string, y: number) {
  const palavras = linha.trim().split(/\s+/);
  if (palavras.length < 2) {
    doc.text(linha, MARGEM, y);
    return;
  }
  const ocupado = palavras.reduce((soma, p) => soma + doc.getTextWidth(p), 0);
  const vao = (UTIL - ocupado) / (palavras.length - 1);
  let x = MARGEM;
  for (const p of palavras) {
    doc.text(p, x, y);
    x += doc.getTextWidth(p) + vao;
  }
}

/** Texto da professora: parágrafos justificados, quebrando página quando precisa. */
function textoProfessora(doc: jsPDF, texto: string, y: number, e: Escala): number {
  y = tituloSecao(doc, "OBSERVAÇÕES PEDAGÓGICAS", y);
  y += 0.8;
  doc.setFont("helvetica", "normal").setFontSize(e.corpo).setTextColor(...TEXTO);
  const paragrafos = limpar(texto)
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (const paragrafo of paragrafos) {
    const linhas: string[] = doc.splitTextToSize(paragrafo, UTIL);
    linhas.forEach((linha, i) => {
      if (y + e.linha > LIMITE_Y) {
        doc.addPage();
        y = TOPO_CONTINUACAO;
        doc.setFont("helvetica", "normal").setFontSize(e.corpo).setTextColor(...TEXTO);
      }
      if (i === linhas.length - 1) doc.text(linha, MARGEM, y);
      else justificar(doc, linha, y);
      y += e.linha;
    });
    y += e.paragrafo;
  }
  return y;
}

/** As três assinaturas lado a lado, com o nome embaixo da linha. */
function assinaturas(doc: jsPDF, y: number): number {
  y = espaco(doc, y + 13, 7);
  const vao = 8;
  const largura = (UTIL - 2 * vao) / 3;
  doc.setDrawColor(100, 116, 139).setLineWidth(0.3);
  doc.setFont("helvetica", "normal").setFontSize(8.5).setTextColor(...TEXTO);
  ["Responsável", "Professora", "Equipe gestora"].forEach((rotulo, i) => {
    const x = MARGEM + i * (largura + vao);
    doc.line(x, y, x + largura, y);
    doc.text(rotulo, x + largura / 2, y + 4, { align: "center" });
  });
  return y + 6;
}

/** Numeração própria por aluno: cada relatório recomeça na página 1. */
function rodape(doc: jsPDF, primeira: number, identificacao: string) {
  const ultima = doc.getNumberOfPages();
  const emitido = new Date().toLocaleDateString("pt-BR");
  for (let p = primeira; p <= ultima; p++) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal").setFontSize(7.5).setTextColor(136, 136, 136);
    doc.text(`${identificacao} · Gerado em ${emitido}`, MARGEM, 290);
    doc.text(`Página ${p - primeira + 1} de ${ultima - primeira + 1}`, DIREITA, 290, { align: "right" });
  }
}

function desenharAluno(
  doc: jsPDF,
  aluno: AlunoRelatorioPedagogico,
  dados: DadosRelatorioPedagogico,
  logo: string,
  e: Escala
) {
  let y = cabecalho(doc, logo, dados, aluno.nome);
  y = quadroDesempenho(doc, aluno.desempenho, dados.trimestre, y, e);
  y = linhaFaltas(doc, aluno.faltas, dados.trimestre, y, e);
  y = textoProfessora(doc, aluno.texto, y, e);
  assinaturas(doc, y);
}

/** Maior escala em que o relatório do aluno cabe numa folha; se nenhuma couber, a menor. */
function escolherEscala(aluno: AlunoRelatorioPedagogico, dados: DadosRelatorioPedagogico, logo: string): Escala {
  for (const e of ESCALAS) {
    const rascunho = new jsPDF({ unit: "mm", format: "a4" });
    desenharAluno(rascunho, aluno, dados, logo, e);
    if (rascunho.getNumberOfPages() === 1) return e;
  }
  return ESCALAS[ESCALAS.length - 1];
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
    desenharAluno(doc, aluno, dados, logo, escolherEscala(aluno, dados, logo));
    rodape(doc, primeira, `${limpar(aluno.nome)} · ${dados.trimestre}º trimestre/${dados.ano}`);
  });

  return doc;
}
