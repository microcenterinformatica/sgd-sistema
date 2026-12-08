"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Download, Eye, FileText, Printer, User, Users } from "lucide-react";
import RequireAuth from "@/components/RequireAuth";
import { api, ApiError } from "@/lib/api";
import { AlunoResumo, AnoLetivo, BoletimAnualAluno, Escola } from "@/lib/types";
import { escolherTurmaInicial, salvarUltimaTurma } from "@/lib/turmaPreferida";
import { useAtribuicoes } from "@/lib/useAtribuicoes";
import { gerarPdfBoletimFinal } from "@/lib/boletim-final-pdf";
import {
  gerarPdfBoletimDetalhado,
  gerarPdfBoletimGrade,
  ModeloBoletim,
  NOMES_MODELO_BOLETIM,
} from "@/lib/boletim-modelos-pdf";
import { PageHeader } from "@/components/PageHeader";
import { NotaArredondada } from "@/components/NotaArredondada";
import { AjusteNotaDialog } from "@/components/AjusteNotaDialog";
import { RelatorioTurmaCard } from "@/components/RelatorioTurmaCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function formatarData(iso: string | null) {
  if (!iso) return "—";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano}`;
}

function BoletinsContent() {
  const { turmas } = useAtribuicoes();
  const [turma, setTurma] = useState("");
  const [alunos, setAlunos] = useState<AlunoResumo[]>([]);
  const [alunoId, setAlunoId] = useState<number | "">("");
  const [escolaNome, setEscolaNome] = useState("");
  const [anoLetivo, setAnoLetivo] = useState<number | null>(null);
  const [modelo, setModelo] = useState<ModeloBoletim>("final");
  const [boletimNaTela, setBoletimNaTela] = useState<BoletimAnualAluno | null>(null);
  const [carregandoAluno, setCarregandoAluno] = useState<"" | "tela" | "pdf">("");
  const [gerandoTurma, setGerandoTurma] = useState(false);

  useEffect(() => {
    api.get<Escola>("/escola").then((e) => setEscolaNome(e.nome)).catch(() => {});
    api
      .get<AnoLetivo[]>("/anos-letivos")
      .then((lista) => {
        const atual = lista.find((a) => a.situacao === "aberto") ?? lista[0];
        if (atual) setAnoLetivo(atual.ano);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (turmas.length === 0) return;
    setTurma((atual) => (atual && turmas.includes(atual) ? atual : escolherTurmaInicial(turmas)));
  }, [turmas]);

  useEffect(() => {
    if (!turma) return;
    api
      .get<AlunoResumo[]>(`/faltas/alunos-turma?turma=${encodeURIComponent(turma)}`)
      .then((lista) => {
        setAlunos(lista);
        const ultimoId = Number(localStorage.getItem("sgd_notas_ultimo_aluno") ?? "");
        setAlunoId(lista.some((a) => a.id === ultimoId) ? ultimoId : "");
      })
      .catch(() => setAlunos([]));
  }, [turma]);

  function selecionarTurma(t: string) {
    setTurma(t);
    setBoletimNaTela(null);
    salvarUltimaTurma(t);
  }

  function selecionarAluno(valor: string) {
    const id = valor ? Number(valor) : "";
    setAlunoId(id);
    setBoletimNaTela(null);
    if (id) localStorage.setItem("sgd_notas_ultimo_aluno", String(id));
  }

  async function buscarBoletimAluno(): Promise<BoletimAnualAluno | null> {
    if (!alunoId) return null;
    try {
      return await api.get<BoletimAnualAluno>(`/boletim-anual?turma=${encodeURIComponent(turma)}&aluno_id=${alunoId}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao buscar o boletim do aluno");
      return null;
    }
  }

  async function verNaTela() {
    setCarregandoAluno("tela");
    try {
      const b = await buscarBoletimAluno();
      if (b) setBoletimNaTela(b);
    } finally {
      setCarregandoAluno("");
    }
  }

  async function imprimirAluno() {
    setCarregandoAluno("pdf");
    try {
      const b = await buscarBoletimAluno();
      if (!b) return;
      const matricula = alunos.find((a) => a.id === b.aluno_id)?.matricula ?? "";
      const info = { escolaNome, anoLetivo, matricula, turma };
      if (modelo === "final") {
        await gerarPdfBoletimFinal([b], info, `boletim_final_${b.aluno_nome}`);
      } else if (modelo === "detalhado") {
        gerarPdfBoletimDetalhado(b, info);
      } else {
        gerarPdfBoletimGrade(b, info);
      }
    } catch {
      toast.error("Erro ao gerar o PDF do boletim");
    } finally {
      setCarregandoAluno("");
    }
  }

  async function imprimirTurma() {
    if (!turma) return;
    setGerandoTurma(true);
    try {
      const boletins = await api.get<BoletimAnualAluno[]>(`/boletim-anual-turma?turma=${encodeURIComponent(turma)}`);
      await gerarPdfBoletimFinal(boletins, { escolaNome, anoLetivo, turma }, `boletim_final_turma_${turma}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar os boletins da turma");
    } finally {
      setGerandoTurma(false);
    }
  }


  return (
    <div className="max-w-6xl mx-auto p-6 space-y-4">
      <PageHeader
        title="Boletins"
        subtitle="Escolha a turma e o que você quer imprimir: o boletim de um aluno, os boletins da turma toda ou o relatório do trimestre."
      />

      <Card>
        <CardContent>
          <div className="max-w-xs space-y-1">
            <Label>Turma</Label>
            <Select value={turma} onValueChange={(v) => v && selecionarTurma(v)}>
              <SelectTrigger className="w-full">
                <SelectValue>{(v: string) => (v ? `Turma ${v}` : "Escolha a turma")}</SelectValue>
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
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="border-b pb-3">
            <CardTitle className="flex items-center gap-2">
              <User className="size-5 text-primary" />
              1. Boletim de um aluno
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              O boletim do ano inteiro de um aluno só, pronto para imprimir e entregar.
            </p>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Aluno</Label>
                <Select value={String(alunoId)} onValueChange={(v) => selecionarAluno(v ?? "")}>
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      {(v: string) => alunos.find((a) => String(a.id) === v)?.nome ?? "Escolha o aluno"}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {alunos.map((a) => (
                      <SelectItem key={a.id} value={String(a.id)}>
                        {a.numero_chamada ? `${a.numero_chamada}. ` : ""}
                        {a.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Formato</Label>
                <Select value={modelo} onValueChange={(v) => v && setModelo(v as ModeloBoletim)}>
                  <SelectTrigger className="w-full">
                    <SelectValue>{(v: string) => NOMES_MODELO_BOLETIM[v as ModeloBoletim]}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(NOMES_MODELO_BOLETIM) as ModeloBoletim[]).map((m) => (
                      <SelectItem key={m} value={m}>
                        {NOMES_MODELO_BOLETIM[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={imprimirAluno} disabled={!alunoId || carregandoAluno !== ""}>
                <Printer />
                {carregandoAluno === "pdf" ? "Gerando..." : "Imprimir boletim (PDF)"}
              </Button>
              <Button variant="outline" onClick={verNaTela} disabled={!alunoId || carregandoAluno !== ""}>
                <Eye />
                {carregandoAluno === "tela" ? "Carregando..." : "Ver notas na tela / ajustar nota"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="border-b pb-3">
            <CardTitle className="flex items-center gap-2">
              <Users className="size-5 text-primary" />
              2. Boletins da turma toda
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Um PDF só com o boletim de todos os alunos da turma, um aluno por página, na ordem da chamada (modelo
              da escola).
            </p>
          </CardHeader>
          <CardContent>
            <Button onClick={imprimirTurma} disabled={!turma || gerandoTurma}>
              <Download />
              {gerandoTurma ? "Gerando..." : `Imprimir boletins da turma${turma ? ` ${turma}` : ""} (PDF)`}
            </Button>
          </CardContent>
        </Card>
      </div>

      {boletimNaTela && (
        <Card>
          <CardHeader className="border-b pb-3">
            <CardTitle>Notas do ano — {boletimNaTela.aluno_nome}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {boletimNaTela.disciplinas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma disciplina atribuída a essa turma ainda.</p>
            ) : (
              boletimNaTela.disciplinas.map((disc) => (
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
                              {t.nota_ajustada}{" "}
                              <span className="text-xs font-normal text-muted-foreground">(ajustada)</span>
                            </>
                          ) : (
                            <>
                              <NotaArredondada final={t.nota_final} calculada={t.nota_calculada} /> / {t.peso_total}
                            </>
                          )}
                        </span>
                        <AjusteNotaDialog
                          alunoId={boletimNaTela.aluno_id}
                          disciplinaId={disc.disciplina_id}
                          trimestre={t.trimestre}
                          ajusteAtual={
                            t.ajuste_id !== null
                              ? { id: t.ajuste_id, nota_ajustada: t.nota_ajustada as number, motivo: t.ajuste_motivo }
                              : null
                          }
                          onSalvo={verNaTela}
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

      <div className="flex items-center gap-2 pt-2">
        <FileText className="size-5 text-primary" />
        <h2 className="text-base font-semibold text-foreground">3. Relatório da turma no trimestre</h2>
      </div>
      <p className="text-sm text-muted-foreground -mt-2">
        Uma folha com todos os alunos da turma, as notas de cada disciplina e as faltas de um trimestre.
      </p>
      {turma && <RelatorioTurmaCard turma={turma} escolaNome={escolaNome} anoLetivo={anoLetivo} />}
    </div>
  );
}

export default function BoletinsPage() {
  return (
    <RequireAuth>
      <BoletinsContent />
    </RequireAuth>
  );
}
