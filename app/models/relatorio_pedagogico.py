from datetime import datetime
from typing import Optional

from sqlalchemy import CheckConstraint, Column, ForeignKeyConstraint, Text, UniqueConstraint
from sqlmodel import Field, SQLModel


class RelatorioPedagogico(SQLModel, table=True):
    """Observações pedagógicas escritas pela professora: um relatório por aluno a cada
    trimestre do ano letivo. As notas do boletim não ficam gravadas aqui; o PDF as
    calcula na hora em que é gerado."""

    __tablename__ = "relatorio_pedagogico"
    __table_args__ = (
        UniqueConstraint("aluno_id", "ano", "trimestre", name="uq_relatorio_pedagogico_aluno_ano_trimestre"),
        CheckConstraint("trimestre BETWEEN 1 AND 3", name="ck_relatorio_pedagogico_trimestre"),
        ForeignKeyConstraint(
            ["escola_id", "aluno_id"], ["aluno.escola_id", "aluno.id"],
            name="relatorio_pedagogico_aluno_composta_fkey",
        ),
    )

    id: Optional[int] = Field(default=None, primary_key=True)
    escola_id: int = Field(foreign_key="escola.id", index=True)
    aluno_id: int = Field(index=True)
    ano: int
    trimestre: int
    # Turma do aluno quando o relatório foi escrito (o aluno pode mudar de turma depois).
    turma: str
    texto: str = Field(sa_column=Column(Text, nullable=False))
    registrado_por_usuario_id: int = Field(foreign_key="usuario.id")
    criado_em: datetime = Field(default_factory=datetime.utcnow)
    atualizado_em: datetime = Field(default_factory=datetime.utcnow)
