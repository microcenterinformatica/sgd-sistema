"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileDown } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { ConfiguracaoPeriodo, DesempenhoAluno } from "@/lib/types";
import {
  CABECALHO_RELATORIO_TURMA,
  disciplinasNaoEncontradas,
  linhasRelatorioTurma,
  montarPdfRelatorioTurma,
} from "@/lib/relatorio-turma";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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

/** Relatório da turma no trimestre, estilo planilha: nº, aluno, notas das 4 disciplinas e faltas. */
export function RelatorioTurmaCard({
  turma,
  escolaNome,
  anoLetivo,
}: {
  turma: string;
  escolaNome: string;
  anoLetivo: number | null;
}) {
  const [trimestre, setTrimestre] = useState(1);
  const [desempenho, setDesempenho] = useState<DesempenhoAluno[] | null>(null);
  const [carregando, setCarregando] = useState(false);

  useEffect(() => {
    api
      .get<ConfiguracaoPeriodo>("/configuracao-periodo")
      .then((c) => setTrimestre(trimestreAtual(c)))
      .catch(() => {});
  }, []);

  async function gerar() {
    if (!turma) return;
    setCarregando(true);
    try {
      setDesempenho(
        await api.get<DesempenhoAluno[]>(
          `/relatorios-pedagogicos/desempenho?turma=${encodeURIComponent(turma)}&trimestre=${trimestre}`
        )
      );
    } catch (err) {
      setDesempenho(null);
      toast.error(err instanceof ApiError ? err.message : "Erro ao gerar o relatório da turma");
    } finally {
      setCarregando(false);
    }
  }

  function baixarPdf() {
    if (!desempenho) return;
    montarPdfRelatorioTurma(linhasRelatorioTurma(desempenho), {
      escola: escolaNome,
      turma,
      ano: anoLetivo,
      trimestre,
    }).save(`notas_turma_${turma.replace(/\s+/g, "_")}_${trimestre}tri.pdf`);
  }

  const linhas = desempenho ? linhasRelatorioTurma(desempenho) : [];
  const faltando = desempenho ? disciplinasNaoEncontradas(desempenho) : [];

  return (
    <Card>
      <CardHeader className="border-b pb-3">
        <CardTitle>Relatório da turma {turma} — notas e faltas do trimestre</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={String(trimestre)}
            onValueChange={(v) => {
              if (!v) return;
              setTrimestre(Number(v));
              setDesempenho(null);
            }}
          >
            <SelectTrigger className="w-[160px]">
              <SelectValue>{(v: string) => `${v}º trimestre`}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {TRIMESTRES.map((t) => (
                <SelectItem key={t} value={String(t)}>
                  {t}º trimestre
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={gerar} disabled={!turma || carregando}>
            {carregando ? "Gerando..." : "Ver relatório da turma"}
          </Button>
          <Button onClick={baixarPdf} disabled={!desempenho || linhas.length === 0}>
            <FileDown className="size-4" />
            Baixar PDF (A4 paisagem)
          </Button>
        </div>

        {faltando.length > 0 && (
          <p className="text-xs text-amber-700">
            Disciplina não encontrada nesta turma (sai &quot;—&quot;): {faltando.join(", ")}.
          </p>
        )}

        {desempenho && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-700 text-white">
                  {CABECALHO_RELATORIO_TURMA.map((c) => (
                    <th key={c} className={`px-2 py-1.5 font-semibold ${c === "Aluno" ? "text-left" : "text-center"}`}>
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l, i) => (
                  <tr key={i} className="border-b even:bg-muted/40">
                    {l.map((celula, j) => (
                      <td
                        key={j}
                        className={`px-2 py-1 ${j === 1 ? "text-left" : "text-center"} ${j === 3 ? "bg-muted/60" : ""}`}
                      >
                        {celula}
                      </td>
                    ))}
                  </tr>
                ))}
                {linhas.length === 0 && (
                  <tr>
                    <td colSpan={CABECALHO_RELATORIO_TURMA.length} className="px-2 py-3 text-muted-foreground">
                      Nenhum aluno nesta turma.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
