"""Observações pedagógicas: relatório escrito pela professora, um por aluno a cada trimestre.

Quem escreve é a professora da turma (papel professor, com atribuição na turma).
Coordenação e direção (admin_escola) só leem.
"""

from datetime import date, datetime

from fastapi import APIRouter, HTTPException, status
from sqlmodel import select

from app.api.deps import CurrentUserDep, SessionDep
from app.api.routes.boletim import (
    _buscar_registros_conduta,
    _calcular_boletim,
    _listar_alunos_por_turma,
    disciplinas_da_turma,
)
from app.core.permissoes import turmas_permitidas
from app.models.aluno import Aluno
from app.models.atividade import Atividade
from app.models.configuracao_periodo import ConfiguracaoPeriodo
from app.models.disciplina import Disciplina
from app.models.lancamento import Lancamento
from app.models.professor import Professor
from app.models.registro_disciplinar import RegistroDisciplinar
from app.models.registro_falta import RegistroFalta
from app.models.relatorio_pedagogico import RelatorioPedagogico
from app.models.usuario import PapelUsuario, Usuario
from app.schemas.relatorio_pedagogico import (
    DesempenhoAluno,
    DesempenhoDisciplina,
    FaltaHistorico,
    FaltasPorOrigem,
    HistoricoAluno,
    NaoEntregueHistorico,
    OcorrenciaHistorico,
    RelatorioPedagogicoAluno,
    RelatorioPedagogicoRead,
    RelatorioPedagogicoSalvar,
    RelatorioPedagogicoTurma,
)

router = APIRouter(tags=["relatorios-pedagogicos"])


def _periodo_do_trimestre(session: SessionDep, escola_id: int, trimestre: int) -> tuple[date, date]:
    if trimestre not in (1, 2, 3):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Trimestre deve ser 1, 2 ou 3")
    config = session.get(ConfiguracaoPeriodo, escola_id)
    inicio = getattr(config, f"trimestre{trimestre}_inicio", None) if config else None
    fim = getattr(config, f"trimestre{trimestre}_fim", None) if config else None
    if inicio is None or fim is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Configure as datas dos trimestres antes (tela Configuração).",
        )
    return inicio, fim


def _verificar_leitura(session: SessionDep, usuario: Usuario, turma: str) -> None:
    turmas = turmas_permitidas(session, usuario)
    if turmas is not None and turma not in turmas:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Você não tem acesso a esta turma.")


def _pode_editar(session: SessionDep, usuario: Usuario, turma: str) -> bool:
    if usuario.papel != PapelUsuario.professor:
        return False
    turmas = turmas_permitidas(session, usuario)
    return turmas is not None and turma in turmas


def _para_leitura(relatorio: RelatorioPedagogico, autores: dict[int, str]) -> RelatorioPedagogicoRead:
    return RelatorioPedagogicoRead(
        id=relatorio.id,
        aluno_id=relatorio.aluno_id,
        ano=relatorio.ano,
        trimestre=relatorio.trimestre,
        turma=relatorio.turma,
        texto=relatorio.texto,
        autor_nome=autores.get(relatorio.registrado_por_usuario_id),
        atualizado_em=relatorio.atualizado_em,
    )


@router.get("/relatorios-pedagogicos", response_model=RelatorioPedagogicoTurma)
def listar_relatorios(turma: str, trimestre: int, session: SessionDep, usuario_atual: CurrentUserDep):
    _verificar_leitura(session, usuario_atual, turma)
    inicio, fim = _periodo_do_trimestre(session, usuario_atual.escola_id, trimestre)
    ano = inicio.year

    alunos = _listar_alunos_por_turma(session, usuario_atual.escola_id, turma)
    relatorios = (
        session.exec(
            select(RelatorioPedagogico).where(
                RelatorioPedagogico.escola_id == usuario_atual.escola_id,
                RelatorioPedagogico.aluno_id.in_([a.id for a in alunos]),
                RelatorioPedagogico.ano == ano,
                RelatorioPedagogico.trimestre == trimestre,
            )
        ).all()
        if alunos
        else []
    )
    autor_ids = {r.registrado_por_usuario_id for r in relatorios}
    autores = (
        {u.id: u.nome for u in session.exec(select(Usuario).where(Usuario.id.in_(autor_ids))).all()}
        if autor_ids
        else {}
    )
    por_aluno = {r.aluno_id: r for r in relatorios}

    return RelatorioPedagogicoTurma(
        turma=turma,
        ano=ano,
        trimestre=trimestre,
        data_inicio=inicio,
        data_fim=fim,
        pode_editar=_pode_editar(session, usuario_atual, turma),
        alunos=[
            RelatorioPedagogicoAluno(
                aluno_id=a.id,
                aluno_nome=a.nome,
                numero_chamada=a.numero_chamada,
                relatorio=_para_leitura(por_aluno[a.id], autores) if a.id in por_aluno else None,
            )
            for a in alunos
        ],
    )


@router.put("/relatorios-pedagogicos", response_model=RelatorioPedagogicoRead | None)
def salvar_relatorio(dados: RelatorioPedagogicoSalvar, session: SessionDep, usuario_atual: CurrentUserDep):
    aluno = session.get(Aluno, dados.aluno_id)
    if aluno is None or aluno.escola_id != usuario_atual.escola_id or not aluno.turma:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Aluno não encontrado")
    if not _pode_editar(session, usuario_atual, aluno.turma):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Somente a professora da turma escreve o relatório. Coordenação e direção podem ler.",
        )
    inicio, _ = _periodo_do_trimestre(session, usuario_atual.escola_id, dados.trimestre)

    relatorio = session.exec(
        select(RelatorioPedagogico).where(
            RelatorioPedagogico.aluno_id == aluno.id,
            RelatorioPedagogico.ano == inicio.year,
            RelatorioPedagogico.trimestre == dados.trimestre,
        )
    ).first()

    texto = dados.texto.strip()
    if not texto:
        if relatorio is not None:
            session.delete(relatorio)
            session.commit()
        return None

    agora = datetime.utcnow()
    if relatorio is None:
        relatorio = RelatorioPedagogico(
            escola_id=usuario_atual.escola_id,
            aluno_id=aluno.id,
            ano=inicio.year,
            trimestre=dados.trimestre,
            turma=aluno.turma,
            texto=texto,
            registrado_por_usuario_id=usuario_atual.id,
            criado_em=agora,
            atualizado_em=agora,
        )
    else:
        relatorio.texto = texto
        relatorio.turma = aluno.turma
        relatorio.registrado_por_usuario_id = usuario_atual.id
        relatorio.atualizado_em = agora
    session.add(relatorio)
    session.commit()
    session.refresh(relatorio)
    return _para_leitura(relatorio, {usuario_atual.id: usuario_atual.nome})


@router.get("/relatorios-pedagogicos/desempenho", response_model=list[DesempenhoAluno])
def desempenho_do_trimestre(
    turma: str,
    trimestre: int,
    session: SessionDep,
    usuario_atual: CurrentUserDep,
    aluno_id: int | None = None,
):
    """Notas do boletim de todas as disciplinas no trimestre, para o PDF do relatório."""
    _verificar_leitura(session, usuario_atual, turma)
    inicio, fim = _periodo_do_trimestre(session, usuario_atual.escola_id, trimestre)

    por_aluno: dict[int, list[DesempenhoDisciplina]] = {}
    for disciplina in disciplinas_da_turma(session, usuario_atual.escola_id, turma):
        boletins = _calcular_boletim(
            session, usuario_atual.escola_id, turma, disciplina.id, inicio, fim, aluno_id, trimestre
        )
        for b in boletins:
            por_aluno.setdefault(b.aluno_id, []).append(
                DesempenhoDisciplina(
                    disciplina_id=disciplina.id,
                    disciplina_nome=disciplina.nome,
                    grupos=b.grupos,
                    nota_calculada=b.nota_calculada,
                    nota_final=b.nota_final,
                    nota_ajustada=b.nota_ajustada,
                    total_faltas=b.total_faltas,
                    faltas_justificadas=b.faltas_justificadas,
                )
            )

    alunos = _listar_alunos_por_turma(session, usuario_atual.escola_id, turma)
    if aluno_id is not None:
        alunos = [a for a in alunos if a.id == aluno_id]
    faltas = _faltas_do_periodo(session, usuario_atual.escola_id, [a.id for a in alunos], inicio, fim)

    resultado: list[DesempenhoAluno] = []
    for a in alunos:
        origens = faltas.get(a.id, {})
        por_origem = [
            FaltasPorOrigem(origem=origem, total=total, justificadas=justificadas)
            for origem, (total, justificadas) in sorted(
                origens.items(), key=lambda item: (item[0] != ORIGEM_CHAMADA_DIARIA, item[0])
            )
        ]
        resultado.append(
            DesempenhoAluno(
                aluno_id=a.id,
                aluno_nome=a.nome,
                numero_chamada=a.numero_chamada,
                disciplinas=por_aluno.get(a.id, []),
                faltas_total=sum(o.total for o in por_origem),
                faltas_justificadas=sum(o.justificadas for o in por_origem),
                faltas_por_origem=por_origem,
            )
        )
    return resultado


ORIGEM_CHAMADA_DIARIA = "Chamada diária"


def _faltas_do_periodo(
    session: SessionDep, escola_id: int, aluno_ids: list[int], inicio: date, fim: date
) -> dict[int, dict[str, tuple[int, int]]]:
    """Por aluno e origem, (total, justificadas). Cada registro de falta conta uma vez:
    a chamada diária (sem disciplina, Fundamental 1) não é multiplicada pelas disciplinas
    da professora da sala."""
    if not aluno_ids:
        return {}
    registros = session.exec(
        select(RegistroFalta).where(
            RegistroFalta.escola_id == escola_id,
            RegistroFalta.aluno_id.in_(aluno_ids),
            RegistroFalta.data >= inicio,
            RegistroFalta.data <= fim,
        )
    ).all()
    disciplina_ids = {r.disciplina_id for r in registros if r.disciplina_id is not None}
    nomes = (
        {d.id: d.nome for d in session.exec(select(Disciplina).where(Disciplina.id.in_(disciplina_ids))).all()}
        if disciplina_ids
        else {}
    )
    resultado: dict[int, dict[str, tuple[int, int]]] = {}
    for r in registros:
        origem = ORIGEM_CHAMADA_DIARIA if r.disciplina_id is None else nomes.get(r.disciplina_id, "Disciplina")
        total, justificadas = resultado.setdefault(r.aluno_id, {}).get(origem, (0, 0))
        resultado[r.aluno_id][origem] = (total + 1, justificadas + (1 if r.justificada else 0))
    return resultado


@router.get("/relatorios-pedagogicos/historico", response_model=list[HistoricoAluno])
def historico_do_trimestre(
    turma: str,
    trimestre: int,
    session: SessionDep,
    usuario_atual: CurrentUserDep,
    aluno_id: int | None = None,
):
    """Ocorrências, faltas e atividades não entregues de cada aluno no trimestre.

    As ocorrências são as mesmas que entram na nota de Comportamento (lançadas por
    pessoas; recuperação automática e bônus do sistema ficam de fora). Nome do professor
    e observação vêm sempre; quem gera o PDF escolhe se aparecem.
    """
    _verificar_leitura(session, usuario_atual, turma)
    inicio, fim = _periodo_do_trimestre(session, usuario_atual.escola_id, trimestre)
    escola_id = usuario_atual.escola_id

    alunos = _listar_alunos_por_turma(session, escola_id, turma)
    if aluno_id is not None:
        alunos = [a for a in alunos if a.id == aluno_id]
    aluno_ids = [a.id for a in alunos]
    if not aluno_ids:
        return []

    registros = _buscar_registros_conduta(session, aluno_ids, inicio, fim)
    professores = {
        p.id: p.nome for p in session.exec(select(Professor).where(Professor.escola_id == escola_id)).all()
    }
    usuarios = {u.id: u.nome for u in session.exec(select(Usuario).where(Usuario.escola_id == escola_id)).all()}

    def professor_nome(r: RegistroDisciplinar) -> str | None:
        if r.professor_id is not None and r.professor_id in professores:
            return professores[r.professor_id]
        return usuarios.get(r.registrado_por_usuario_id)

    faltas = session.exec(
        select(RegistroFalta)
        .where(
            RegistroFalta.escola_id == escola_id,
            RegistroFalta.aluno_id.in_(aluno_ids),
            RegistroFalta.data >= inicio,
            RegistroFalta.data <= fim,
        )
        .order_by(RegistroFalta.data)
    ).all()
    disciplinas = {d.id: d.nome for d in session.exec(select(Disciplina).where(Disciplina.escola_id == escola_id)).all()}

    nao_entregues = session.exec(
        select(Lancamento, Atividade)
        .join(Atividade, Lancamento.atividade_id == Atividade.id)
        .where(
            Lancamento.aluno_id.in_(aluno_ids),
            Atividade.escola_id == escola_id,
            Atividade.ativo == True,  # noqa: E712
            Lancamento.fez == False,  # noqa: E712
        )
    ).all()

    por_aluno = {
        a.id: HistoricoAluno(aluno_id=a.id, ocorrencias=[], faltas=[], nao_entregues=[]) for a in alunos
    }
    for aid, lista in registros.items():
        por_aluno[aid].ocorrencias = [
            OcorrenciaHistorico(
                data_hora=r.data_hora,
                tipo=r.tipo.value,
                descricao=r.descricao,
                peso=r.peso,
                professor_nome=professor_nome(r),
                observacao=r.observacao,
            )
            for r in lista
        ]
    for f in faltas:
        origem = ORIGEM_CHAMADA_DIARIA if f.disciplina_id is None else disciplinas.get(f.disciplina_id, "Disciplina")
        por_aluno[f.aluno_id].faltas.append(FaltaHistorico(data=f.data, justificada=f.justificada, origem=origem))
    for lancamento, atividade in nao_entregues:
        data_evento = atividade.data_entrega or atividade.data
        if inicio <= data_evento <= fim:
            por_aluno[lancamento.aluno_id].nao_entregues.append(
                NaoEntregueHistorico(
                    disciplina_nome=disciplinas.get(atividade.disciplina_id, "Disciplina"),
                    titulo=atividade.titulo,
                    data=data_evento,
                )
            )
    for h in por_aluno.values():
        h.nao_entregues.sort(key=lambda n: (n.disciplina_nome, n.data))
    return [por_aluno[a.id] for a in alunos]
