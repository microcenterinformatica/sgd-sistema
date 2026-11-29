"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, Circle, FileDown, Lock, Save } from "lucide-react";
import RequireAuth from "@/components/RequireAuth";
import { api, ApiError } from "@/lib/api";
import {
  ConfiguracaoPeriodo,
  DesempenhoAluno,
  HistoricoAluno,
  Escola,
  RelatorioPedagogicoAluno,
  RelatorioPedagogicoRead,
  RelatorioPedagogicoTurma,
} from "@/lib/types";
import { escolherTurmaInicial, salvarUltimaTurma } from "@/lib/turmaPreferida";
import { useAtribuicoes } from "@/lib/useAtribuicoes";
import { gerarPdfRelatorioPedagogico } from "@/lib/relatorio-pedagogico-pdf";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const TRIMESTRES = [1, 2, 3];

/** Trimestre em que a data de hoje cai; fora deles, o último que já começou. */
function trimestreAtual(config: ConfiguracaoPeriodo): number {
  const hoje = new Date().toISOString().slice(0, 10);
  let escolhido = 1;
  for (const t of TRIMESTRES) {
    const inicio = config[`trimestre${t}_inicio` as keyof ConfiguracaoPeriodo];
    if (inicio && inicio <= hoje) escolhido = t;
  }
  return escolhido;
}

function formatarDataHora(iso: string): string {
  // O backend grava em UTC sem fuso; o "Z" faz o navegador converter para o horário local.
  return new Date(iso.endsWith("Z") ? iso : `${iso}Z`).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function ObservacoesContent() {
  const { turmas } = useAtribuicoes();
  const [turma, setTurma] = useState("");
  const [trimestre, setTrimestre] = useState<number | null>(null);
  const [escolaNome, setEscolaNome] = useState("");

  const [dados, setDados] = useState<RelatorioPedagogicoTurma | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [alunoId, setAlunoId] = useState<number | null>(null);
  const [texto, setTexto] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [gerandoPdf, setGerandoPdf] = useState(false);
  // Folha extra do PDF com o histórico disciplinar do trimestre; a professora escolhe o que aparece.
  const [incluirHistorico, setIncluirHistorico] = useState(false);
  const [mostrarProfessor, setMostrarProfessor] = useState(true);
  const [mostrarObservacao, setMostrarObservacao] = useState(false);

  useEffect(() => {
    api.get<Escola>("/escola").then((e) => setEscolaNome(e.nome)).catch(() => {});
    api
      .get<ConfiguracaoPeriodo>("/configuracao-periodo")
      .then((c) => setTrimestre(trimestreAtual(c)))
      .catch(() => setTrimestre(1));
  }, []);

  useEffect(() => {
    if (turmas.length === 0) return;
    setTurma((atual) => (atual && turmas.includes(atual) ? atual : escolherTurmaInicial(turmas)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turmas.length]);

  const alunoAtual = dados?.alunos.find((a) => a.aluno_id === alunoId) ?? null;
  const textoSalvo = alunoAtual?.relatorio?.texto ?? "";
  const alterado = texto.trim() !== textoSalvo.trim();

  function podeTrocar(): boolean {
    return !alterado || window.confirm("O texto deste aluno não foi salvo. Descartar as alterações?");
  }

  async function carregar() {
    if (!turma || !trimestre) return;
    setCarregando(true);
    try {
      const resultado = await api.get<RelatorioPedagogicoTurma>(
        `/relatorios-pedagogicos?turma=${encodeURIComponent(turma)}&trimestre=${trimestre}`
      );
      setDados(resultado);
      const primeiro = resultado.alunos[0] ?? null;
      setAlunoId(primeiro?.aluno_id ?? null);
      setTexto(primeiro?.relatorio?.texto ?? "");
    } catch (err) {
      setDados(null);
      toast.error(err instanceof ApiError ? err.message : "Erro ao carregar os relatórios");
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turma, trimestre]);

  function selecionarTurma(t: string) {
    if (!podeTrocar()) return;
    setTurma(t);
    salvarUltimaTurma(t);
  }

  function selecionarTrimestre(t: number) {
    if (!podeTrocar()) return;
    setTrimestre(t);
  }

  function selecionarAluno(a: RelatorioPedagogicoAluno) {
    if (a.aluno_id === alunoId || !podeTrocar()) return;
    setAlunoId(a.aluno_id);
    setTexto(a.relatorio?.texto ?? "");
  }

  async function salvar() {
    if (!alunoId || !trimestre || !dados) return;
    setSalvando(true);
    try {
      const salvo = await api.put<RelatorioPedagogicoRead | null>("/relatorios-pedagogicos", {
        aluno_id: alunoId,
        trimestre,
        texto,
      });
      setDados({
        ...dados,
        alunos: dados.alunos.map((a) => (a.aluno_id === alunoId ? { ...a, relatorio: salvo } : a)),
      });
      setTexto(salvo?.texto ?? "");
      toast.success(salvo ? "Relatório salvo." : "Relatório apagado.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao salvar o relatório");
    } finally {
      setSalvando(false);
    }
  }

  async function gerarPdf(alunos: RelatorioPedagogicoAluno[], nomeArquivo: string) {
    if (!dados || !trimestre) return;
    const comTexto = alunos.filter((a) => a.relatorio);
    if (comTexto.length === 0) {
      toast.error("Nenhum relatório escrito para gerar o PDF.");
      return;
    }
    setGerandoPdf(true);
    try {
      const filtroAluno = comTexto.length === 1 ? `&aluno_id=${comTexto[0].aluno_id}` : "";
      const consulta = `turma=${encodeURIComponent(turma)}&trimestre=${trimestre}${filtroAluno}`;
      const [desempenho, historicos] = await Promise.all([
        api.get<DesempenhoAluno[]>(`/relatorios-pedagogicos/desempenho?${consulta}`),
        incluirHistorico
          ? api.get<HistoricoAluno[]>(`/relatorios-pedagogicos/historico?${consulta}`)
          : Promise.resolve([] as HistoricoAluno[]),
      ]);
      const porAluno = new Map(desempenho.map((d) => [d.aluno_id, d]));
      const historicoPorAluno = new Map(historicos.map((h) => [h.aluno_id, h]));
      await gerarPdfRelatorioPedagogico(
        comTexto.map((a) => {
          const d = porAluno.get(a.aluno_id);
          return {
            nome: a.aluno_nome,
            texto: a.relatorio!.texto,
            desempenho: d?.disciplinas ?? [],
            faltas: {
              total: d?.faltas_total ?? 0,
              justificadas: d?.faltas_justificadas ?? 0,
              porOrigem: d?.faltas_por_origem ?? [],
            },
            historico: historicoPorAluno.get(a.aluno_id),
          };
        }),
        { escola: escolaNome, turma, ano: dados.ano, trimestre },
        nomeArquivo,
        { mostrarProfessor, mostrarObservacao }
      );
      const faltando = alunos.length - comTexto.length;
      if (faltando > 0) toast.info(`${faltando} aluno(s) sem relatório ficaram de fora do PDF.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar o PDF");
    } finally {
      setGerandoPdf(false);
    }
  }

  const escritos = dados?.alunos.filter((a) => a.relatorio).length ?? 0;
  const podeEditar = dados?.pode_editar ?? false;

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-4">
      <PageHeader
        title="Observações Pedagógicas"
        subtitle="Relatório individual do aluno por trimestre. O PDF traz as notas do boletim, as faltas do trimestre, o texto da professora e as assinaturas."
      />

      <Card>
        <CardContent className="grid sm:grid-cols-3 gap-3 items-end">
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
          <div className="space-y-1">
            <Label>Trimestre</Label>
            <Select
              value={trimestre ? String(trimestre) : ""}
              onValueChange={(v) => v && selecionarTrimestre(Number(v))}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{(v: string) => (v ? `${v}º trimestre` : "Trimestre")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {TRIMESTRES.map((t) => (
                  <SelectItem key={t} value={String(t)}>
                    {t}º trimestre
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            disabled={!dados || escritos === 0 || gerandoPdf}
            onClick={() => dados && gerarPdf(dados.alunos, `relatorios_turma_${turma}_${trimestre}tri`)}
          >
            <FileDown className="size-4" />
            PDF da turma ({escritos})
          </Button>
        </CardContent>
        <CardContent className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label
            className="flex items-center gap-2 font-medium"
            title="Acrescenta uma folha com as ocorrências, faltas e atividades não entregues do trimestre"
          >
            <input
              type="checkbox"
              checked={incluirHistorico}
              onChange={(e) => setIncluirHistorico(e.target.checked)}
              className="size-4 accent-primary"
            />
            Incluir histórico disciplinar no PDF (folha extra)
          </label>
          {incluirHistorico && (
            <>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={mostrarProfessor}
                  onChange={(e) => setMostrarProfessor(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Mostrar nome do(a) professor(a)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={mostrarObservacao}
                  onChange={(e) => setMostrarObservacao(e.target.checked)}
                  className="size-4 accent-primary"
                />
                Mostrar observações das ocorrências
              </label>
            </>
          )}
        </CardContent>
      </Card>

      {carregando && <p className="text-sm text-muted-foreground">Carregando…</p>}

      {dados && !carregando && (
        <div className="grid md:grid-cols-[18rem_1fr] gap-4 items-start">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Alunos · {escritos} de {dados.alunos.length} escritos
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ul className="max-h-[32rem] md:max-h-[40rem] overflow-y-auto divide-y">
                {dados.alunos.map((a) => {
                  const ativo = a.aluno_id === alunoId;
                  return (
                    <li key={a.aluno_id}>
                      <button
                        type="button"
                        onClick={() => selecionarAluno(a)}
                        className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-muted ${
                          ativo ? "bg-muted font-medium" : ""
                        }`}
                      >
                        {a.relatorio ? (
                          <CheckCircle2 className="size-4 shrink-0 text-green-600" />
                        ) : (
                          <Circle className="size-4 shrink-0 text-muted-foreground" />
                        )}
                        <span className="truncate">
                          {a.numero_chamada ? `${a.numero_chamada}. ` : ""}
                          {a.aluno_nome}
                        </span>
                      </button>
                    </li>
                  );
                })}
                {dados.alunos.length === 0 && (
                  <li className="px-4 py-3 text-sm text-muted-foreground">Nenhum aluno nesta turma.</li>
                )}
              </ul>
            </CardContent>
          </Card>

          {alunoAtual && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  {alunoAtual.aluno_nome} · {dados.trimestre}º trimestre / {dados.ano}
                </CardTitle>
                <p className="text-xs text-muted-foreground">
                  {alunoAtual.relatorio
                    ? `Salvo por ${alunoAtual.relatorio.autor_nome ?? "—"} em ${formatarDataHora(alunoAtual.relatorio.atualizado_em)}`
                    : "Ainda sem relatório neste trimestre."}
                  {alterado && <span className="text-amber-600"> · alterações não salvas</span>}
                </p>
              </CardHeader>
              <CardContent className="space-y-3">
                {!podeEditar && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5">
                    <Lock className="size-3.5" />
                    Somente leitura: quem escreve o relatório é a professora da turma.
                  </p>
                )}
                <Textarea
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  readOnly={!podeEditar}
                  placeholder={
                    podeEditar
                      ? "Escreva aqui o relatório do aluno: aspecto acadêmico, comportamento, lições de casa, intervenções realizadas e orientações à família. Deixe uma linha em branco entre os parágrafos."
                      : "Sem texto."
                  }
                  className="min-h-[28rem] text-base leading-relaxed"
                />
                <div className="flex flex-wrap gap-2 justify-between items-center">
                  <span className="text-xs text-muted-foreground">{texto.length.toLocaleString("pt-BR")} caracteres</span>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={!alunoAtual.relatorio || alterado || gerandoPdf}
                      title={alterado ? "Salve o texto antes de gerar o PDF" : undefined}
                      onClick={() => gerarPdf([alunoAtual], `relatorio_${alunoAtual.aluno_nome}_${trimestre}tri`)}
                    >
                      <FileDown className="size-4" />
                      PDF deste aluno
                    </Button>
                    {podeEditar && (
                      <Button disabled={!alterado || salvando} onClick={salvar}>
                        <Save className="size-4" />
                        {salvando ? "Salvando…" : "Salvar"}
                      </Button>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

export default function ObservacoesPedagogicasPage() {
  return (
    <RequireAuth>
      <ObservacoesContent />
    </RequireAuth>
  );
}
