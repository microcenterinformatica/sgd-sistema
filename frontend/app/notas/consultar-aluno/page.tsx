"use client";

import { useEffect, useMemo, useState } from "react";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "sonner";
import { BookOpen, CalendarCheck, ClipboardList, Coins, Download, FileText, ListChecks, Lock } from "lucide-react";
import RequireAuth from "@/components/RequireAuth";
import { api, ApiError, baixarArquivo } from "@/lib/api";
import { calcularStatus } from "@/lib/conduta";
import { pluralMoeda } from "@/lib/extrato-veracoins";
import {
  Aluno,
  AlunoResumo,
  AnoLetivo,
  AtividadePendenciaRead,
  AtividadeResumoItem,
  BoletimAluno,
  BoletimAnualAluno,
  ConfiguracaoRanking,
  ConteudoAulaRead,
  Escola,
  FaltaRead,
  FaltaResumoItem,
  LancamentoAlunoRead,
  Punicao,
  RegistroDisciplinar,
  TipoAtividade,
} from "@/lib/types";
import {
  escolherDisciplinaInicial,
  escolherTurmaInicial,
  salvarUltimaDisciplina,
  salvarUltimaTurma,
} from "@/lib/turmaPreferida";
import { useAtribuicoes } from "@/lib/useAtribuicoes";
import { PageHeader } from "@/components/PageHeader";
import { NotaArredondada } from "@/components/NotaArredondada";
import { RelatorioTurmaCard } from "@/components/RelatorioTurmaCard";
import { BoletimTurmaCard } from "@/components/BoletimTurmaCard";
import { gerarPdfBoletimFinal } from "@/lib/boletim-final-pdf";
import { AtividadesResumoCard } from "@/components/AtividadesResumoCard";
import { ExtratoVeracoins } from "@/components/ExtratoVeracoins";
import { PendenciasAtividadesCard } from "@/components/PendenciasAtividadesCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

type Aba = "periodo" | "frequencia" | "atividades" | "historico_disciplinar" | "conteudo" | "extrato";

const ABAS: { value: Aba; label: string; icon: typeof FileText; descricao: string }[] = [
  { value: "conteudo", label: "Conteúdo", icon: BookOpen, descricao: "O que foi lecionado em cada aula da disciplina." },
  { value: "frequencia", label: "Frequência", icon: CalendarCheck, descricao: "Faltas registradas no período, por aluno ou pela turma toda." },
  { value: "atividades", label: "Atividades", icon: ListChecks, descricao: "O que foi lançado e entregue, por aluno, ou o % de conclusão da turma." },
  {
    value: "historico_disciplinar",
    label: "Histórico Disciplinar",
    icon: ClipboardList,
    descricao: "Veja na tela a indisciplina e o mérito do aluno (ou da turma toda) e, se quiser, baixe o relatório em PDF pra enviar ao responsável.",
  },
  {
    value: "extrato",
    // O nome da moeda é configurável por escola; o rótulo final é montado na tela.
    label: "Extrato",
    icon: Coins,
    descricao: "A conta que forma o total de cada aluno, com cada mérito, ocorrência, falta e atividade não entregue. Escolha um aluno ou a turma toda.",
  },
  {
    value: "periodo",
    label: "Boletim",
    icon: FileText,
    descricao: "Nota final num intervalo de datas (aluno ou turma toda), ou o boletim anual completo com exportação em PDF.",
  },
];

const ROTULOS_TIPO: Record<TipoAtividade, string> = {
  atividade: "Atividade",
  prova: "Prova",
};

function formatarData(iso: string | null) {
  if (!iso) return "—";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function BadgePrazo({ noPrazo }: { noPrazo: boolean | null }) {
  if (noPrazo === null) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <Badge className={noPrazo ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}>
      {noPrazo ? "no prazo" : "atrasado"}
    </Badge>
  );
}

function AjusteNotaDialog({
  alunoId,
  disciplinaId,
  trimestre,
  ajusteAtual,
  onSalvo,
}: {
  alunoId: number;
  disciplinaId: number;
  trimestre: number;
  ajusteAtual: { id: number; nota_ajustada: number; motivo: string | null } | null;
  onSalvo: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [nota, setNota] = useState(ajusteAtual ? String(ajusteAtual.nota_ajustada) : "");
  const [motivo, setMotivo] = useState(ajusteAtual?.motivo ?? "");
  const [salvando, setSalvando] = useState(false);

  function abrir(v: boolean) {
    if (v) {
      setNota(ajusteAtual ? String(ajusteAtual.nota_ajustada) : "");
      setMotivo(ajusteAtual?.motivo ?? "");
    }
    setAberto(v);
  }

  async function salvar() {
    if (!nota || !motivo.trim()) return;
    setSalvando(true);
    try {
      await api.put("/boletim/ajuste", {
        aluno_id: alunoId,
        disciplina_id: disciplinaId,
        trimestre,
        nota_ajustada: Number(nota),
        motivo: motivo.trim(),
      });
      toast.success("Nota ajustada com sucesso");
      setAberto(false);
      onSalvo();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao ajustar nota");
    } finally {
      setSalvando(false);
    }
  }

  async function remover() {
    if (!ajusteAtual) return;
    if (!confirm("Remover o ajuste e voltar para a nota calculada automaticamente?")) return;
    setSalvando(true);
    try {
      await api.delete(`/boletim/ajuste/${ajusteAtual.id}`);
      toast.success("Ajuste removido");
      setAberto(false);
      onSalvo();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao remover ajuste");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={abrir}>
      <DialogTrigger render={<span />}>
        <Button variant="outline" size="sm">
          {ajusteAtual ? "Editar ajuste" : "Ajustar nota"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajustar nota — {trimestre}º trimestre</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label title="Substitui a nota calculada automaticamente pelas atividades, sem apagar o histórico de lançamentos.">
              Nota final ajustada
            </Label>
            <Input type="number" step="0.1" value={nota} onChange={(e) => setNota(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label>Motivo do ajuste</Label>
            <Textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              rows={2}
              placeholder="Ex: aluno com laudo, decisão pedagógica do conselho de classe..."
            />
          </div>
        </div>
        <DialogFooter className="sm:justify-between">
          {ajusteAtual ? (
            <Button variant="destructive" onClick={remover} disabled={salvando}>
              Remover ajuste
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={salvando || !nota || !motivo.trim()}>
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type ModeloBoletim = "final" | "grade" | "detalhado";

const NOMES_MODELO_BOLETIM: Record<ModeloBoletim, string> = {
  final: "Boletim final (escola)",
  grade: "Grade por trimestre",
  detalhado: "Detalhado por disciplina",
};

interface CabecalhoBoletim {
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

function gerarPdfBoletimGrade(boletim: BoletimAnualAluno, info: CabecalhoBoletim) {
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

function gerarPdfBoletimDetalhado(boletim: BoletimAnualAluno, info: CabecalhoBoletim) {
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

function normalizarNome(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();
}

function prioridadeDisciplina(nome: string): number {
  const normalizado = normalizarNome(nome);
  if (normalizado === "portugues") return 0;
  if (normalizado === "matematica") return 1;
  return 2;
}

function periodoTexto(dataInicio: string, dataFim: string): string {
  if (!dataInicio && !dataFim) return "Histórico completo";
  if (dataInicio && dataFim) return `${formatarData(dataInicio)} a ${formatarData(dataFim)}`;
  if (dataInicio) return `A partir de ${formatarData(dataInicio)}`;
  return `Até ${formatarData(dataFim)}`;
}

function gerarPdfConteudoUnico(
  conteudos: ConteudoAulaRead[],
  turma: string,
  disciplinaNome: string,
  dataInicio: string,
  dataFim: string
) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("Relatório de Conteúdo Lecionado", 14, 18);
  doc.setFontSize(11);
  doc.text(`Turma: ${turma}`, 14, 28);
  doc.text(`Disciplina: ${disciplinaNome}`, 14, 35);
  doc.text(`Período: ${periodoTexto(dataInicio, dataFim)}`, 14, 42);

  autoTable(doc, {
    startY: 48,
    head: [["Data", "Conteúdo"]],
    body: conteudos.map((c) => [formatarData(c.data), c.conteudo]),
    columnStyles: { 0: { cellWidth: 26 } },
    styles: { valign: "top" },
  });

  doc.save(`conteudo_turma-${turma}_${disciplinaNome.replace(/\s+/g, "_")}.pdf`);
}

function gerarPdfConteudoAgrupado(grupos: GrupoConteudo[], dataInicio: string, dataFim: string) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("Relatório de Conteúdo Lecionado", 14, 18);
  doc.setFontSize(11);
  doc.text("Todas as turmas e disciplinas", 14, 26);
  doc.text(`Período: ${periodoTexto(dataInicio, dataFim)}`, 14, 33);

  let y = 42;
  for (const grupo of grupos) {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFontSize(12);
    doc.text(`Turma ${grupo.turma} — ${grupo.disciplinaNome}`, 14, y);
    y += 4;

    autoTable(doc, {
      startY: y,
      head: [["Data", "Conteúdo"]],
      body: grupo.itens.map((c) => [formatarData(c.data), c.conteudo]),
      columnStyles: { 0: { cellWidth: 26 } },
      styles: { valign: "top" },
      margin: { left: 14, right: 14 },
    });

    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  doc.save("conteudo_todas_disciplinas.pdf");
}

function FaltasResumoTurmaCard({ resumo }: { resumo: FaltaResumoItem[] }) {
  const ordenado = [...resumo].sort((a, b) => b.total_faltas - a.total_faltas);
  return (
    <Card>
      <CardHeader className="border-b pb-3">
        <CardTitle>Faltas da turma no período</CardTitle>
      </CardHeader>
      <CardContent className="divide-y">
        {ordenado.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma falta registrada nessa turma/disciplina.</p>
        ) : (
          ordenado.map((r) => (
            <div key={r.aluno_id} className="py-2 flex items-center justify-between text-sm first:pt-0">
              <span className="text-foreground">{r.aluno_nome}</span>
              <span className={`font-semibold ${r.total_faltas >= 5 ? "text-destructive" : "text-muted-foreground"}`}>
                {r.total_faltas} falta(s)
              </span>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function DisciplinaTurmaCard({ alunos, punicoes }: { alunos: Aluno[]; punicoes: Punicao[] }) {
  const ordenado = [...alunos].sort((a, b) => b.pontos_atuais - a.pontos_atuais);
  return (
    <Card>
      <CardHeader className="border-b pb-3">
        <CardTitle>Histórico disciplinar da turma</CardTitle>
      </CardHeader>
      <CardContent className="divide-y">
        {ordenado.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum aluno encontrado nessa turma.</p>
        ) : (
          ordenado.map((a) => (
            <div key={a.id} className="py-2 flex items-center justify-between text-sm first:pt-0">
              <span className="text-foreground">{a.nome}</span>
              <div className="flex items-center gap-3">
                <Badge variant="secondary">{calcularStatus(a.pontos_atuais, punicoes)}</Badge>
                <span className="font-semibold text-foreground w-16 text-right">{a.pontos_atuais} pts</span>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function ConteudoCard({ conteudos }: { conteudos: ConteudoAulaRead[] }) {
  return (
    <Card>
      <CardHeader className="border-b pb-3">
        <CardTitle>Conteúdo lecionado</CardTitle>
      </CardHeader>
      <CardContent className="divide-y">
        {conteudos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum conteúdo registrado no período.</p>
        ) : (
          conteudos.map((c) => (
            <div key={c.id} className="py-2 text-sm first:pt-0">
              <p className="text-xs text-muted-foreground">{formatarData(c.data)}</p>
              <p className="text-foreground whitespace-pre-wrap">{c.conteudo}</p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

interface GrupoConteudo {
  turma: string;
  disciplinaNome: string;
  itens: ConteudoAulaRead[];
}

function ConteudoAgrupadoCard({ grupos }: { grupos: GrupoConteudo[] }) {
  return (
    <Card>
      <CardHeader className="border-b pb-3">
        <CardTitle>Conteúdo lecionado — todas as turmas e disciplinas</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {grupos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum conteúdo registrado no período.</p>
        ) : (
          grupos.map((grupo) => (
            <div key={`${grupo.turma}-${grupo.disciplinaNome}`} className="rounded-lg border">
              <div className="px-3 py-2 border-b bg-muted/40 rounded-t-lg">
                <span className="text-sm font-semibold text-foreground">
                  Turma {grupo.turma} — {grupo.disciplinaNome}
                </span>
              </div>
              <div className="divide-y">
                {grupo.itens.map((c) => (
                  <div key={c.id} className="px-3 py-2 text-sm">
                    <p className="text-xs text-muted-foreground">{formatarData(c.data)}</p>
                    <p className="text-foreground whitespace-pre-wrap">{c.conteudo}</p>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function ConsultarAlunoContent() {
  const { dados: dadosAtribuicoes, turmas, disciplinasDaTurma } = useAtribuicoes();
  const [todasDisciplinas, setTodasDisciplinas] = useState(true);
  const [conteudosAgrupados, setConteudosAgrupados] = useState<GrupoConteudo[] | null>(null);
  const [turma, setTurma] = useState("");
  const [disciplinaId, setDisciplinaId] = useState<number | "">("");
  const [alunos, setAlunos] = useState<AlunoResumo[]>([]);
  const [alunoId, setAlunoId] = useState<number | "todos" | "">("");
  const [dataInicio, setDataInicio] = useState("");
  const [dataFim, setDataFim] = useState("");
  const [aba, setAba] = useState<Aba>("conteudo");

  const [lancamentos, setLancamentos] = useState<LancamentoAlunoRead[] | null>(null);
  const [boletim, setBoletim] = useState<BoletimAluno | null>(null);
  const [boletimTurma, setBoletimTurma] = useState<BoletimAluno[] | null>(null);
  const [boletimAnual, setBoletimAnual] = useState<BoletimAnualAluno | null>(null);
  const [carregandoBoletimAnual, setCarregandoBoletimAnual] = useState(false);
  const [escolaNome, setEscolaNome] = useState("");
  const [nomeMoeda, setNomeMoeda] = useState("");
  const [anoLetivoAtual, setAnoLetivoAtual] = useState<number | null>(null);
  const [modeloBoletim, setModeloBoletim] = useState<ModeloBoletim>("final");
  const [gerandoBoletimTurma, setGerandoBoletimTurma] = useState(false);
  const [faltasDetalhe, setFaltasDetalhe] = useState<FaltaRead[] | null>(null);
  const [faltasResumoTurma, setFaltasResumoTurma] = useState<FaltaResumoItem[] | null>(null);
  const [atividadesResumoTurma, setAtividadesResumoTurma] = useState<AtividadeResumoItem[] | null>(null);
  const [pendenciasAtividades, setPendenciasAtividades] = useState<AtividadePendenciaRead[] | null>(null);
  const [registrosDisciplinares, setRegistrosDisciplinares] = useState<RegistroDisciplinar[] | null>(null);
  const [alunoDetalhe, setAlunoDetalhe] = useState<Aluno | null>(null);
  const [alunosTurmaCompletos, setAlunosTurmaCompletos] = useState<Aluno[]>([]);
  const [conteudos, setConteudos] = useState<ConteudoAulaRead[] | null>(null);
  const [punicoes, setPunicoes] = useState<Punicao[]>([]);
  const [diasRelatorio, setDiasRelatorio] = useState("3650");
  const [incluirProfessorRelatorio, setIncluirProfessorRelatorio] = useState(true);
  const [incluirObservacoesRelatorio, setIncluirObservacoesRelatorio] = useState(true);
  const [gerandoRelatorioPdf, setGerandoRelatorioPdf] = useState(false);
  const [gerandoConteudoPdf, setGerandoConteudoPdf] = useState(false);
  const [linkWhatsappRelatorio, setLinkWhatsappRelatorio] = useState<string | null>(null);

  const registrosDisciplinaresFiltrados = (registrosDisciplinares ?? []).filter(
    (r) =>
      (!dataInicio || r.data_hora.slice(0, 10) >= dataInicio) &&
      (!dataFim || r.data_hora.slice(0, 10) <= dataFim)
  );

  useEffect(() => {
    api.get<Punicao[]>("/punicoes").then(setPunicoes).catch(() => {});
    api.get<Escola>("/escola").then((e) => setEscolaNome(e.nome)).catch(() => {});
    api.get<ConfiguracaoRanking>("/configuracao-ranking").then((c) => setNomeMoeda(c.nome_moeda)).catch(() => {});
    api
      .get<AnoLetivo[]>("/anos-letivos")
      .then((lista) => {
        const atual = lista.find((a) => a.situacao === "aberto") ?? lista[0];
        if (atual) setAnoLetivoAtual(atual.ano);
      })
      .catch(() => {});
    const modeloSalvo = localStorage.getItem("sgd_boletim_modelo");
    if (modeloSalvo === "final" || modeloSalvo === "grade" || modeloSalvo === "detalhado") setModeloBoletim(modeloSalvo);
  }, []);

  function selecionarModeloBoletim(modelo: ModeloBoletim) {
    setModeloBoletim(modelo);
    localStorage.setItem("sgd_boletim_modelo", modelo);
  }

  const alunosCompletosPorId = useMemo(
    () => new Map(alunosTurmaCompletos.map((a) => [a.id, a])),
    [alunosTurmaCompletos]
  );

  useEffect(() => {
    if (turmas.length === 0) return;
    setTurma((atual) => (atual && turmas.includes(atual) ? atual : escolherTurmaInicial(turmas)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turmas]);

  const disciplinasDisponiveis = turma ? disciplinasDaTurma(turma) : [];

  useEffect(() => {
    if (disciplinasDisponiveis.length === 0) {
      setDisciplinaId("");
      return;
    }
    const ids = disciplinasDisponiveis.map((d) => d.disciplina_id);
    setDisciplinaId((atual) => (atual && ids.includes(atual) ? atual : escolherDisciplinaInicial(ids)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turma, disciplinasDisponiveis.length]);

  function selecionarTurma(t: string) {
    setTurma(t);
    salvarUltimaTurma(t);
  }

  function selecionarDisciplina(id: number) {
    setDisciplinaId(id);
    salvarUltimaDisciplina(id);
  }

  function selecionarAluno(valor: string) {
    if (valor === "todos") {
      setAlunoId("todos");
      return;
    }
    const id = valor ? Number(valor) : "";
    setAlunoId(id);
    if (id) localStorage.setItem("sgd_notas_ultimo_aluno", String(id));
  }

  useEffect(() => {
    if (!turma) return;
    api
      .get<AlunoResumo[]>(`/faltas/alunos-turma?turma=${encodeURIComponent(turma)}`)
      .then((lista) => {
        setAlunos(lista);
        const ultimoId = Number(localStorage.getItem("sgd_notas_ultimo_aluno") ?? "");
        setAlunoId(lista.some((a) => a.id === ultimoId) ? ultimoId : "");
      });
  }, [turma]);

  async function verBoletimAnual() {
    if (!alunoId || alunoId === "todos") return;
    setCarregandoBoletimAnual(true);
    setBoletimAnual(null);
    setBoletim(null);
    setBoletimTurma(null);
    try {
      const resultado = await api.get<BoletimAnualAluno>(
        `/boletim-anual?turma=${encodeURIComponent(turma)}&aluno_id=${alunoId}`
      );
      setBoletimAnual(resultado);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar boletim anual");
    } finally {
      setCarregandoBoletimAnual(false);
    }
  }

  async function baixarBoletimFinalTurma() {
    if (!turma) return;
    setGerandoBoletimTurma(true);
    try {
      const boletins = await api.get<BoletimAnualAluno[]>(`/boletim-anual-turma?turma=${encodeURIComponent(turma)}`);
      await gerarPdfBoletimFinal(
        boletins,
        { escolaNome, anoLetivo: anoLetivoAtual, turma },
        `boletim_final_turma_${turma}`
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar o boletim final da turma");
    } finally {
      setGerandoBoletimTurma(false);
    }
  }

  async function consultarPeriodo() {
    if (!alunoId || !disciplinaId) return;
    setBoletim(null);
    setBoletimTurma(null);
    setBoletimAnual(null);
    try {
      const boletimParams = new URLSearchParams({ turma, disciplina_id: String(disciplinaId) });
      if (dataInicio) boletimParams.set("data_inicio", dataInicio);
      if (dataFim) boletimParams.set("data_fim", dataFim);

      if (alunoId === "todos") {
        const [boletins, todosAlunos] = await Promise.all([
          api.get<BoletimAluno[]>(`/boletim?${boletimParams.toString()}`),
          api.get<Aluno[]>("/alunos"),
        ]);
        setBoletimTurma(boletins);
        setAlunosTurmaCompletos(todosAlunos);
        return;
      }

      boletimParams.set("aluno_id", String(alunoId));
      const boletins = await api.get<BoletimAluno[]>(`/boletim?${boletimParams.toString()}`);
      setBoletim(boletins[0] ?? null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao consultar boletim");
    }
  }

  async function consultarFrequencia() {
    if (!alunoId || !disciplinaId) return;
    setFaltasDetalhe(null);
    setFaltasResumoTurma(null);
    setAlunoDetalhe(null);
    try {
      if (alunoId === "todos") {
        const resumo = await api.get<FaltaResumoItem[]>(
          `/faltas/resumo?disciplina_id=${disciplinaId}&turma=${encodeURIComponent(turma)}`
        );
        setFaltasResumoTurma(resumo);
        return;
      }
      const [faltas, alunoCompleto] = await Promise.all([
        api.get<FaltaRead[]>(`/faltas?aluno_id=${alunoId}&disciplina_id=${disciplinaId}`),
        api.get<Aluno>(`/alunos/${alunoId}`),
      ]);
      setFaltasDetalhe(faltas.filter((f) => (!dataInicio || f.data >= dataInicio) && (!dataFim || f.data <= dataFim)));
      setAlunoDetalhe(alunoCompleto);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao consultar faltas");
    }
  }

  async function consultarAtividades() {
    if (!alunoId || !disciplinaId) return;
    setLancamentos(null);
    setAtividadesResumoTurma(null);
    setPendenciasAtividades(null);
    try {
      if (alunoId === "todos") {
        const [resumo, pendencias] = await Promise.all([
          api.get<AtividadeResumoItem[]>(
            `/atividades/resumo?turma=${encodeURIComponent(turma)}&disciplina_id=${disciplinaId}`
          ),
          api.get<AtividadePendenciaRead[]>(
            `/atividades/pendencias?turma=${encodeURIComponent(turma)}&disciplina_id=${disciplinaId}`
          ),
        ]);
        setAtividadesResumoTurma(resumo);
        setPendenciasAtividades(pendencias);
        return;
      }
      const params = new URLSearchParams({ disciplina_id: String(disciplinaId) });
      if (dataInicio) params.set("data_inicio", dataInicio);
      if (dataFim) params.set("data_fim", dataFim);
      const lista = await api.get<LancamentoAlunoRead[]>(`/alunos/${alunoId}/lancamentos?${params.toString()}`);
      setLancamentos(lista);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao consultar atividades");
    }
  }

  async function consultarDisciplina() {
    if (!alunoId) return;
    setRegistrosDisciplinares(null);
    setAlunoDetalhe(null);
    try {
      if (alunoId === "todos") {
        const todosAlunos = await api.get<Aluno[]>("/alunos");
        setAlunosTurmaCompletos(todosAlunos.filter((a) => a.turma === turma));
        return;
      }
      const [registros, alunoCompleto] = await Promise.all([
        api.get<RegistroDisciplinar[]>(`/registros?aluno_id=${alunoId}`),
        api.get<Aluno>(`/alunos/${alunoId}`),
      ]);
      setRegistrosDisciplinares(registros);
      setAlunoDetalhe(alunoCompleto);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao consultar disciplina");
    }
  }

  function paramsRelatorio(): string {
    const params = new URLSearchParams();
    // Período explícito (data início/fim, aba Disciplina) tem prioridade sobre o
    // dropdown de "últimos N dias" — mesma prioridade aplicada no backend.
    if (dataInicio || dataFim) {
      if (dataInicio) params.set("data_inicio", dataInicio);
      if (dataFim) params.set("data_fim", dataFim);
    } else {
      params.set("dias", diasRelatorio);
    }
    params.set("incluir_professor", String(incluirProfessorRelatorio));
    params.set("incluir_observacoes", String(incluirObservacoesRelatorio));
    return params.toString();
  }

  async function executarDownloadRelatorio() {
    if (typeof alunoId !== "number") return;
    const alunoSelecionado = alunos.find((a) => a.id === alunoId);
    try {
      await baixarArquivo(
        `/alunos/${alunoId}/relatorio-disciplinar?${paramsRelatorio()}`,
        `relatorio_${alunoSelecionado?.matricula ?? alunoId}.pdf`
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar relatório");
    } finally {
      setGerandoRelatorioPdf(false);
    }
  }

  async function baixarRelatorioDisciplinar() {
    if (typeof alunoId !== "number") return;
    setGerandoRelatorioPdf(true);
    try {
      const resp = await api.get<{ whatsapp_link: string | null }>(
        `/alunos/${alunoId}/relatorio-disciplinar-whatsapp?${paramsRelatorio()}`
      );
      if (resp.whatsapp_link) {
        setLinkWhatsappRelatorio(resp.whatsapp_link);
        setGerandoRelatorioPdf(false);
        return;
      }
      await executarDownloadRelatorio();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar relatório");
      setGerandoRelatorioPdf(false);
    }
  }

  async function confirmarEnvioWhatsappRelatorio(enviar: boolean) {
    const link = linkWhatsappRelatorio;
    setLinkWhatsappRelatorio(null);
    setGerandoRelatorioPdf(true);
    await executarDownloadRelatorio();
    if (enviar && link) {
      window.open(link, "_blank", "noopener,noreferrer");
    }
  }

  async function buscarConteudoTodasDisciplinas(): Promise<GrupoConteudo[] | null> {
    if (!dadosAtribuicoes) return null;
    setConteudosAgrupados(null);
    try {
      const vistos = new Set<string>();
      const combosUnicos = dadosAtribuicoes.combinacoes.filter((c) => {
        const chave = `${c.turma}-${c.disciplina_id}`;
        if (vistos.has(chave)) return false;
        vistos.add(chave);
        return true;
      });
      const grupos = await Promise.all(
        combosUnicos.map(async (c) => {
          const itens = await api.get<ConteudoAulaRead[]>(
            `/faltas/conteudo?turma=${encodeURIComponent(c.turma)}&disciplina_id=${c.disciplina_id}`
          );
          return {
            turma: c.turma,
            disciplinaNome: c.disciplina_nome,
            itens: itens
              .filter((item) => (!dataInicio || item.data >= dataInicio) && (!dataFim || item.data <= dataFim))
              .sort((a, b) => (a.data < b.data ? -1 : 1)),
          };
        })
      );
      const resultado = grupos
        .filter((g) => g.itens.length > 0)
        .sort(
          (a, b) =>
            a.turma.localeCompare(b.turma) ||
            prioridadeDisciplina(a.disciplinaNome) - prioridadeDisciplina(b.disciplinaNome) ||
            a.disciplinaNome.localeCompare(b.disciplinaNome)
        );
      setConteudosAgrupados(resultado);
      return resultado;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao consultar conteúdo");
      return null;
    }
  }

  async function buscarConteudoUnico(): Promise<ConteudoAulaRead[] | null> {
    if (!disciplinaId) return null;
    setConteudos(null);
    try {
      const lista = await api.get<ConteudoAulaRead[]>(
        `/faltas/conteudo?turma=${encodeURIComponent(turma)}&disciplina_id=${disciplinaId}`
      );
      const filtrada = lista
        .filter((c) => (!dataInicio || c.data >= dataInicio) && (!dataFim || c.data <= dataFim))
        .sort((a, b) => (a.data < b.data ? -1 : 1));
      setConteudos(filtrada);
      return filtrada;
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao consultar conteúdo");
      return null;
    }
  }

  async function consultarConteudo() {
    setConteudos(null);
    setConteudosAgrupados(null);
    if (todasDisciplinas) {
      await buscarConteudoTodasDisciplinas();
      return;
    }
    await buscarConteudoUnico();
  }

  async function baixarRelatorioConteudo() {
    setGerandoConteudoPdf(true);
    try {
      if (todasDisciplinas) {
        const grupos = await buscarConteudoTodasDisciplinas();
        if (!grupos) return;
        if (grupos.length === 0) {
          toast.error("Nenhum conteúdo registrado no período selecionado.");
          return;
        }
        gerarPdfConteudoAgrupado(grupos, dataInicio, dataFim);
        return;
      }
      if (!disciplinaId) return;
      const lista = await buscarConteudoUnico();
      if (!lista) return;
      if (lista.length === 0) {
        toast.error("Nenhum conteúdo registrado no período selecionado.");
        return;
      }
      const disciplinaNome =
        disciplinasDisponiveis.find((d) => d.disciplina_id === disciplinaId)?.disciplina_nome ?? "Disciplina";
      gerarPdfConteudoUnico(lista, turma, disciplinaNome, dataInicio, dataFim);
    } finally {
      setGerandoConteudoPdf(false);
    }
  }

  function consultar() {
    if (aba === "periodo") return consultarPeriodo();
    if (aba === "frequencia") return consultarFrequencia();
    if (aba === "atividades") return consultarAtividades();
    if (aba === "conteudo") return consultarConteudo();
  }

  const modoTodasDisciplinas = aba === "conteudo" && todasDisciplinas;
  const mostrarTurma = !modoTodasDisciplinas;
  const mostrarDisciplina = aba !== "historico_disciplinar" && aba !== "extrato";
  const mostrarAluno = aba !== "conteudo";
  const mostrarPeriodo =
    aba === "periodo" || aba === "frequencia" || aba === "atividades" || aba === "conteudo" || aba === "historico_disciplinar";
  const consultarDesabilitado = aba === "conteudo" ? (todasDisciplinas ? false : !disciplinaId) : !alunoId || !disciplinaId;

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-4">
      <PageHeader title="Consultas" subtitle="Escolha o que você quer consultar." />

      <Tabs value={aba} onValueChange={(v) => v && setAba(v as Aba)}>
        <TabsList>
          {ABAS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value}>
              <Icon />
              {value === "extrato" && nomeMoeda ? `Extrato de ${pluralMoeda(nomeMoeda)}` : label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <p className="text-sm text-muted-foreground -mt-2">{ABAS.find((a) => a.value === aba)?.descricao}</p>

      <Card>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {mostrarTurma && (
              <div className="space-y-1">
                <Label>Turma</Label>
                <Select value={turma} onValueChange={(v) => v && selecionarTurma(v)}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{(v: string) => (v ? `Turma ${v}` : "Turma")}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {turmas.map((t) => (
                      <SelectItem key={t} value={t}>
                        Turma {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {mostrarDisciplina && (
              <div className="space-y-1">
                <Label>Disciplina</Label>
                <Select
                  value={aba === "conteudo" && todasDisciplinas ? "todas" : disciplinaId ? String(disciplinaId) : ""}
                  onValueChange={(v) => {
                    if (v === "todas") {
                      setTodasDisciplinas(true);
                      return;
                    }
                    setTodasDisciplinas(false);
                    if (v) selecionarDisciplina(Number(v));
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(v: string) =>
                        v === "todas"
                          ? "Todas as disciplinas"
                          : v
                            ? disciplinasDisponiveis.find((d) => String(d.disciplina_id) === v)?.disciplina_nome
                            : "Disciplina"
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {aba === "conteudo" && (
                      <SelectItem value="todas">Todas as disciplinas vinculadas</SelectItem>
                    )}
                    {disciplinasDisponiveis.map((d) => (
                      <SelectItem key={d.disciplina_id} value={String(d.disciplina_id)}>
                        {d.disciplina_nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {mostrarAluno && (
              <div className="space-y-1">
                <Label>Aluno</Label>
                <Select value={String(alunoId)} onValueChange={(v) => selecionarAluno(v ?? "")}>
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(v: string) => {
                        if (!v) return "Selecione...";
                        if (v === "todos") return "Todos os alunos da turma";
                        return alunos.find((a) => String(a.id) === v)?.nome ?? "Selecione...";
                      }}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os alunos da turma</SelectItem>
                    {alunos.map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {mostrarPeriodo && (
              <div className="space-y-1 lg:col-span-2">
                <Label>Período</Label>
                <div className="flex flex-wrap items-center gap-2">
                  <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="flex-1 min-w-[150px]" />
                  <span className="text-xs text-muted-foreground shrink-0">até</span>
                  <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="flex-1 min-w-[150px]" />
                </div>
              </div>
            )}
          </div>

          {aba === "periodo" ? (
            <div className="space-y-3">
              <Button onClick={consultarPeriodo} disabled={!alunoId || !disciplinaId}>
                Consultar
              </Button>
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t">
                <span className="text-sm text-muted-foreground mr-auto">
                  Boletim anual completo, com exportação em PDF:
                </span>
                <Button
                  variant="outline"
                  onClick={verBoletimAnual}
                  disabled={!alunoId || alunoId === "todos" || carregandoBoletimAnual}
                >
                  {carregandoBoletimAnual ? "Gerando..." : "Ver boletim anual"}
                </Button>
                <Button variant="outline" onClick={baixarBoletimFinalTurma} disabled={!turma || gerandoBoletimTurma}>
                  <Download />
                  {gerandoBoletimTurma ? "Gerando..." : "Boletim final da turma (PDF)"}
                </Button>
              </div>
              {alunoId === "todos" && (
                <p className="text-xs text-muted-foreground">
                  Para ver o boletim anual na tela, selecione um aluno (não &quot;todos&quot;). O boletim
                  final da turma toda sai em PDF, um aluno por página.
                </p>
              )}
            </div>
          ) : aba === "historico_disciplinar" ? (
            <div className="space-y-3">
              <Button onClick={consultarDisciplina} disabled={!alunoId}>
                Consultar
              </Button>
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t">
                <span className="text-sm text-muted-foreground mr-auto">
                  Relatório em PDF pra enviar ao responsável:
                </span>
                <Select
                  value={diasRelatorio}
                  onValueChange={(v) => setDiasRelatorio(v ?? "7")}
                  disabled={!!(dataInicio || dataFim)}
                >
                  <SelectTrigger className="w-[160px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="7">Últimos 7 dias</SelectItem>
                    <SelectItem value="15">Últimos 15 dias</SelectItem>
                    <SelectItem value="30">Últimos 30 dias</SelectItem>
                    <SelectItem value="3650">Histórico completo</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="outline"
                  onClick={baixarRelatorioDisciplinar}
                  disabled={typeof alunoId !== "number" || gerandoRelatorioPdf}
                >
                  {gerandoRelatorioPdf ? "Gerando..." : "Baixar relatório (PDF)"}
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={incluirProfessorRelatorio}
                    onChange={(e) => setIncluirProfessorRelatorio(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Incluir nome do(a) professor(a)
                </label>
                <label className="flex items-center gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    checked={incluirObservacoesRelatorio}
                    onChange={(e) => setIncluirObservacoesRelatorio(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                  Incluir observações do(a) professor(a)
                </label>
              </div>
              {alunoId === "todos" && (
                <p className="text-xs text-muted-foreground">
                  O relatório em PDF é individual — selecione um aluno específico (não &quot;todos&quot;) pra
                  baixar. A consulta na tela funciona pra turma toda.
                </p>
              )}
            </div>
          ) : aba === "extrato" ? (
            alunoId ? null : <p className="text-sm text-muted-foreground">Selecione um aluno ou &quot;Todos os alunos da turma&quot;.</p>
          ) : aba === "conteudo" ? (
            <div className="space-y-3">
              <Button onClick={consultar} disabled={consultarDesabilitado}>
                Consultar
              </Button>
              <div className="flex flex-wrap items-center gap-3 pt-3 border-t">
                <span className="text-sm text-muted-foreground mr-auto">
                  Relatório para impressão (PDF), com o conteúdo do período selecionado
                  {todasDisciplinas ? " (todas as disciplinas)" : disciplinaId ? " (disciplina selecionada)" : ""}:
                </span>
                <Button
                  variant="outline"
                  onClick={baixarRelatorioConteudo}
                  disabled={gerandoConteudoPdf || (!todasDisciplinas && !disciplinaId)}
                >
                  {gerandoConteudoPdf ? "Gerando..." : "Baixar relatório (PDF)"}
                </Button>
              </div>
            </div>
          ) : (
            <Button onClick={consultar} disabled={consultarDesabilitado}>
              Consultar
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={!!linkWhatsappRelatorio}
        onOpenChange={(open) => !open && confirmarEnvioWhatsappRelatorio(false)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar relatório ao responsável?</DialogTitle>
            <DialogDescription>
              O PDF será baixado agora. Deseja também abrir o WhatsApp do responsável com uma
              mensagem pronta, pra você só anexar o arquivo baixado na conversa?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => confirmarEnvioWhatsappRelatorio(false)}>
              Não, só baixar
            </Button>
            <Button variant="success" onClick={() => confirmarEnvioWhatsappRelatorio(true)}>
              Sim, enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {aba === "periodo" && turma && (
        <RelatorioTurmaCard turma={turma} escolaNome={escolaNome} anoLetivo={anoLetivoAtual} />
      )}

      {aba === "periodo" && boletimAnual && (
        <Card>
          <CardHeader className="flex-row items-center justify-between border-b pb-3 flex-wrap gap-2">
            <CardTitle>Boletim anual — {boletimAnual.aluno_nome}</CardTitle>
            <div className="flex items-center gap-2">
              <Select
                value={modeloBoletim}
                onValueChange={(v) => v && selecionarModeloBoletim(v as ModeloBoletim)}
              >
                <SelectTrigger className="w-[240px]">
                  <SelectValue>{(v: string) => `Modelo: ${NOMES_MODELO_BOLETIM[v as ModeloBoletim]}`}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="final">Boletim final (escola)</SelectItem>
                  <SelectItem value="grade">Grade por trimestre</SelectItem>
                  <SelectItem value="detalhado">Detalhado por disciplina</SelectItem>
                </SelectContent>
              </Select>
              <Button
                size="sm"
                onClick={() => {
                  const matricula = alunos.find((a) => a.id === boletimAnual.aluno_id)?.matricula ?? "";
                  const info = { escolaNome, anoLetivo: anoLetivoAtual, matricula, turma };
                  if (modeloBoletim === "final") {
                    gerarPdfBoletimFinal([boletimAnual], info, `boletim_final_${boletimAnual.aluno_nome}`).catch(
                      () => toast.error("Erro ao gerar o PDF do boletim final")
                    );
                  } else if (modeloBoletim === "detalhado") {
                    gerarPdfBoletimDetalhado(boletimAnual, info);
                  } else {
                    gerarPdfBoletimGrade(boletimAnual, info);
                  }
                }}
              >
                <Download />
                Baixar PDF
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {boletimAnual.disciplinas.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nenhuma disciplina atribuída a essa turma ainda.
              </p>
            ) : (
              boletimAnual.disciplinas.map((disc) => (
                <div key={disc.disciplina_id} className="rounded-lg border">
                  <div className="px-3 py-2 border-b flex items-center justify-between bg-muted/40 rounded-t-lg">
                    <span className="text-sm font-semibold text-foreground">{disc.disciplina_nome}</span>
                    <Badge className={disc.aprovado ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}>
                      {disc.aprovado ? "Aprovado" : "Reprovado"}
                    </Badge>
                  </div>
                  <div className="divide-y">
                    {disc.trimestres.map((t) => (
                      <div key={t.trimestre} className="px-3 py-2 flex items-center justify-between gap-4">
                        <span className="text-sm text-foreground">
                          {t.trimestre}º trimestre
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            ({formatarData(t.data_inicio)} a {formatarData(t.data_fim)})
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground">{t.total_faltas} falta(s)</span>
                        <span className="text-sm font-bold text-foreground" title={t.ajuste_motivo ?? undefined}>
                          {t.nota_ajustada !== null ? (
                            <>
                              <span className="text-muted-foreground line-through font-normal">{t.nota_calculada}</span>{" "}
                              {t.nota_ajustada}
                            </>
                          ) : (
                            <NotaArredondada final={t.nota_final} calculada={t.nota_calculada} />
                          )}{" "}
                          / {t.peso_total}
                        </span>
                        <AjusteNotaDialog
                          alunoId={boletimAnual.aluno_id}
                          disciplinaId={disc.disciplina_id}
                          trimestre={t.trimestre}
                          ajusteAtual={
                            t.ajuste_id !== null
                              ? { id: t.ajuste_id, nota_ajustada: t.nota_ajustada as number, motivo: t.ajuste_motivo }
                              : null
                          }
                          onSalvo={verBoletimAnual}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="px-3 py-2 border-t flex items-center justify-between">
                    <span className="text-sm font-semibold text-foreground">
                      Média final: <NotaArredondada final={disc.media_final} calculada={disc.media_calculada} />
                    </span>
                    <span className="text-sm text-muted-foreground">{disc.total_faltas} falta(s) no ano</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {aba === "periodo" && boletimTurma && (
        <BoletimTurmaCard boletim={boletimTurma} alunosCompletosPorId={alunosCompletosPorId} punicoes={punicoes} />
      )}

      {aba === "periodo" && boletim && (
        <Card>
          <CardHeader className="flex-row items-center justify-between border-b pb-3">
            <CardTitle>Boletim do período</CardTitle>
            <div className="flex items-center gap-3">
              <span className="text-xs text-muted-foreground">{boletim.total_faltas} falta(s)</span>
              <span className="text-sm font-bold text-foreground">
                {boletim.nota_ajustada !== null ? (
                  boletim.nota_final
                ) : (
                  <NotaArredondada final={boletim.nota_final} calculada={boletim.nota_calculada} />
                )}{" "}
                / {boletim.peso_total}
              </span>
            </div>
          </CardHeader>
          <CardContent className="divide-y">
            {boletim.grupos.map((g) => (
              <div key={g.categoria} className="py-2 flex items-center justify-between text-sm first:pt-0">
                <span className="text-muted-foreground">
                  {g.automatica ? (
                    <>
                      <Lock className="inline size-3 mr-1 -mt-0.5" />
                      {g.categoria} (peso {g.peso}) · conduta automática · {g.quantidade_ocorrencias} registro(s) · nota{" "}
                      {g.media}
                    </>
                  ) : (
                    <>
                      {g.categoria} (peso {g.peso}) · {g.quantidade_atividades} atividade(s) · média {g.media}
                    </>
                  )}
                </span>
                <span className="font-medium text-foreground">{g.pontos} pts</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {aba === "frequencia" && faltasResumoTurma && <FaltasResumoTurmaCard resumo={faltasResumoTurma} />}

      {aba === "frequencia" && alunoDetalhe && (
        <Card>
          <CardHeader className="flex-row items-center justify-between border-b pb-3">
            <CardTitle>Faltas no período</CardTitle>
            <span className="text-xs text-muted-foreground">{faltasDetalhe?.length ?? 0} falta(s)</span>
          </CardHeader>
          <CardContent className="divide-y">
            {faltasDetalhe === null ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : faltasDetalhe.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma falta registrada no período.</p>
            ) : (
              [...faltasDetalhe]
                .sort((a, b) => (a.data < b.data ? 1 : -1))
                .map((f) => (
                  <div key={f.id} className="py-2 flex items-center justify-between text-sm first:pt-0">
                    <span className="text-foreground">{formatarData(f.data)}</span>
                    <Badge className={f.justificada ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}>
                      {f.justificada ? "justificada" : "não justificada"}
                    </Badge>
                  </div>
                ))
            )}
          </CardContent>
        </Card>
      )}

      {aba === "atividades" && atividadesResumoTurma && <AtividadesResumoCard resumo={atividadesResumoTurma} />}

      {aba === "atividades" && pendenciasAtividades && (
        <PendenciasAtividadesCard pendencias={pendenciasAtividades} />
      )}

      {aba === "atividades" && lancamentos !== null && (
        <Card>
          {lancamentos.length === 0 ? (
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Nenhum lançamento encontrado para esse aluno no período selecionado.
              </p>
            </CardContent>
          ) : (
            <ul className="divide-y">
              {lancamentos.map((l) => (
                <li key={l.id} className="px-(--card-spacing) py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-foreground">{l.atividade_titulo}</p>
                    <p className="text-xs text-muted-foreground">
                      {ROTULOS_TIPO[l.atividade_tipo]} · lançada em {formatarData(l.atividade_data)}
                      {l.atividade_data_entrega && <> · entrega até {formatarData(l.atividade_data_entrega)}</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-right">
                    <span className="text-xs text-muted-foreground">
                      {l.fez === null ? "não registrado" : l.fez ? "fez" : "não fez"}
                      {l.entregue_em && <> · entregue em {formatarData(l.entregue_em)}</>}
                    </span>
                    <span className="text-sm font-semibold text-foreground w-10 text-right">{l.nota ?? "—"}</span>
                    <BadgePrazo noPrazo={l.no_prazo} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {aba === "historico_disciplinar" && alunoId === "todos" && alunosTurmaCompletos.length > 0 && (
        <DisciplinaTurmaCard alunos={alunosTurmaCompletos} punicoes={punicoes} />
      )}

      {aba === "historico_disciplinar" && alunoDetalhe && (
        <Card>
          <CardHeader className="flex-row items-center justify-between border-b pb-3">
            <CardTitle>Histórico Disciplinar</CardTitle>
            <div className="flex items-center gap-3">
              <Badge variant="secondary">{calcularStatus(alunoDetalhe.pontos_atuais, punicoes)}</Badge>
              <span className="text-sm font-bold text-foreground">{alunoDetalhe.pontos_atuais} pontos</span>
            </div>
          </CardHeader>
          <CardContent className="divide-y">
            {registrosDisciplinares === null ? (
              <p className="text-sm text-muted-foreground">Carregando...</p>
            ) : registrosDisciplinaresFiltrados.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {registrosDisciplinares.length === 0
                  ? "Nenhuma indisciplina ou mérito registrado."
                  : "Nenhuma indisciplina ou mérito registrado no período selecionado."}
              </p>
            ) : (
              registrosDisciplinaresFiltrados.map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between gap-3 text-sm first:pt-0">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant={r.tipo === "infracao" ? "destructive" : "secondary"}>
                        {r.tipo === "infracao" ? "Indisciplina" : "Mérito"}
                      </Badge>
                      <span className="font-medium text-foreground">{r.descricao}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {new Date(r.data_hora).toLocaleString("pt-BR")}
                      {r.professor_nome ? ` — Professor(a): ${r.professor_nome}` : ""}
                      {r.observacao ? ` — ${r.observacao}` : ""}
                    </p>
                  </div>
                  <span className={`font-semibold shrink-0 ${r.peso >= 0 ? "text-destructive" : "text-emerald-600"}`}>
                    {r.peso >= 0 ? `+${r.peso}` : r.peso}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {aba === "extrato" && (
        <ExtratoVeracoins turma={turma} alunoId={alunoId} escolaNome={escolaNome} onSelecionar={selecionarAluno} />
      )}

      {aba === "conteudo" && !todasDisciplinas && conteudos && <ConteudoCard conteudos={conteudos} />}

      {aba === "conteudo" && todasDisciplinas && conteudosAgrupados && (
        <ConteudoAgrupadoCard grupos={conteudosAgrupados} />
      )}
    </div>
  );
}

export default function ConsultarAlunoPage() {
  return (
    <RequireAuth>
      <ConsultarAlunoContent />
    </RequireAuth>
  );
}
