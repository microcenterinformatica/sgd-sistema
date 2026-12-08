from datetime import date
from typing import Optional

from sqlmodel import SQLModel


class BoletimGrupoPeso(SQLModel):
    categoria: str
    peso: float
    quantidade_atividades: int
    media: float
    pontos: float
    # Categoria de conduta: nota calculada pelos registros disciplinares, sem atividades.
    automatica: bool = False
    quantidade_ocorrencias: int = 0


class BoletimAluno(SQLModel):
    aluno_id: int
    aluno_nome: str
    grupos: list[BoletimGrupoPeso]
    peso_total: float
    nota_calculada: float
    nota_final: float
    nota_ajustada: Optional[float] = None
    ajuste_motivo: Optional[str] = None
    ajuste_id: Optional[int] = None
    total_faltas: int
    faltas_justificadas: int


class BoletimTrimestre(SQLModel):
    trimestre: int
    data_inicio: Optional[date]
    data_fim: Optional[date]
    grupos: list[BoletimGrupoPeso]
    peso_total: float
    nota_calculada: float
    nota_final: float
    nota_ajustada: Optional[float] = None
    ajuste_motivo: Optional[str] = None
    ajuste_id: Optional[int] = None
    total_faltas: int
    faltas_justificadas: int


class BoletimDisciplinaAnual(SQLModel):
    disciplina_id: int
    disciplina_nome: str
    trimestres: list[BoletimTrimestre]
    # Média dos 3 trimestres antes do arredondamento de 0,5 em 0,5.
    media_calculada: float
    media_final: float
    aprovado: bool
    total_faltas: int
    # Professor(es) atribuído(s) à disciplina na turma, separados por " / ".
    professor_nome: Optional[str] = None
    # Fundamental 1, disciplinas do regente: a falta é do dia e se repete em todas elas.
    faltas_compartilhadas: bool = False


class ResumoDisciplinarAno(SQLModel):
    """Ocorrências individuais lançadas por pessoas no ano letivo (sem as automáticas e as de turma)."""
    infracoes: int
    meritos: int
    pontos_atuais: int


class BoletimAnualAluno(SQLModel):
    aluno_id: int
    aluno_nome: str
    matricula: Optional[str] = None
    disciplinas: list[BoletimDisciplinaAnual]
    # Faltas do ano sem repetir a falta do dia do regente (Fundamental 1) em cada disciplina dele.
    total_faltas_ano: int = 0
    resumo_disciplinar: Optional[ResumoDisciplinarAno] = None
