from datetime import date, datetime
from typing import Optional

from pydantic import Field
from sqlmodel import SQLModel

from app.schemas.boletim import BoletimGrupoPeso


class RelatorioPedagogicoSalvar(SQLModel):
    aluno_id: int
    trimestre: int = Field(ge=1, le=3)
    # Texto vazio apaga o relatório do trimestre.
    texto: str = Field(max_length=20000)


class RelatorioPedagogicoRead(SQLModel):
    id: int
    aluno_id: int
    ano: int
    trimestre: int
    turma: str
    texto: str
    autor_nome: Optional[str] = None
    atualizado_em: datetime


class RelatorioPedagogicoAluno(SQLModel):
    aluno_id: int
    aluno_nome: str
    numero_chamada: Optional[int] = None
    relatorio: Optional[RelatorioPedagogicoRead] = None


class RelatorioPedagogicoTurma(SQLModel):
    turma: str
    ano: int
    trimestre: int
    data_inicio: date
    data_fim: date
    pode_editar: bool
    alunos: list[RelatorioPedagogicoAluno]


class DesempenhoDisciplina(SQLModel):
    disciplina_id: int
    disciplina_nome: str
    grupos: list[BoletimGrupoPeso]
    nota_calculada: float
    nota_final: float
    nota_ajustada: Optional[float] = None
    total_faltas: int
    faltas_justificadas: int


class FaltasPorOrigem(SQLModel):
    # "Chamada diária" (Fundamental 1, professora da sala) ou o nome da disciplina.
    origem: str
    total: int
    justificadas: int


class DesempenhoAluno(SQLModel):
    aluno_id: int
    aluno_nome: str = ""
    numero_chamada: Optional[int] = None
    disciplinas: list[DesempenhoDisciplina]
    # Cada falta registrada conta uma vez (a chamada diária do Fundamental 1 não se
    # repete por disciplina, ao contrário do total_faltas de cada disciplina no boletim).
    faltas_total: int = 0
    faltas_justificadas: int = 0
    faltas_por_origem: list[FaltasPorOrigem] = []
