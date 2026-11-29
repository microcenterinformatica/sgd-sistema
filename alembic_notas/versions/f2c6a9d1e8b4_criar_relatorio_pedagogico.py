"""criar relatorio_pedagogico (observacoes pedagogicas por aluno e trimestre)

Revision ID: f2c6a9d1e8b4
Revises: e5b8c2f7a9d3
Create Date: 2026-11-28 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'f2c6a9d1e8b4'
down_revision: Union[str, None] = 'e5b8c2f7a9d3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "relatorio_pedagogico",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("escola_id", sa.Integer(), sa.ForeignKey("escola.id"), nullable=False),
        sa.Column("aluno_id", sa.Integer(), nullable=False),
        sa.Column("ano", sa.Integer(), nullable=False),
        sa.Column("trimestre", sa.Integer(), nullable=False),
        sa.Column("turma", sa.String(), nullable=False),
        sa.Column("texto", sa.Text(), nullable=False),
        sa.Column("registrado_por_usuario_id", sa.Integer(), sa.ForeignKey("usuario.id"), nullable=False),
        sa.Column("criado_em", sa.DateTime(), nullable=False),
        sa.Column("atualizado_em", sa.DateTime(), nullable=False),
        sa.UniqueConstraint("aluno_id", "ano", "trimestre", name="uq_relatorio_pedagogico_aluno_ano_trimestre"),
        sa.CheckConstraint("trimestre BETWEEN 1 AND 3", name="ck_relatorio_pedagogico_trimestre"),
        sa.ForeignKeyConstraint(
            ["escola_id", "aluno_id"], ["aluno.escola_id", "aluno.id"],
            name="relatorio_pedagogico_aluno_composta_fkey",
        ),
    )
    op.create_index("ix_relatorio_pedagogico_escola_id", "relatorio_pedagogico", ["escola_id"])
    op.create_index("ix_relatorio_pedagogico_aluno_id", "relatorio_pedagogico", ["aluno_id"])


def downgrade() -> None:
    op.drop_table("relatorio_pedagogico")
