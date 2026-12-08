from datetime import date, datetime, timedelta

from app.api.routes.registros import DESCRICAO_MERITO_TURMA
from app.models.atribuicao import Atribuicao
from app.models.configuracao_periodo import ConfiguracaoPeriodo
from app.models.disciplina import Disciplina
from app.models.professor import Professor
from app.models.registro_disciplinar import RegistroDisciplinar, TipoRegistro
from app.models.registro_falta import RegistroFalta
from app.models.turma import SegmentoTurma
from app.models.usuario import PapelUsuario

HOJE = date.today()


def test_boletim_final_da_turma(client, fabrica, session):
    escola = fabrica.escola()
    turma = fabrica.turma(escola)
    turma.segmento = SegmentoTurma.fundamental_1
    session.add(turma)
    ana = fabrica.aluno(escola, turma, nome="Ana")
    bia = fabrica.aluno(escola, turma, nome="Bia")
    session.add(
        ConfiguracaoPeriodo(
            escola_id=escola.id,
            trimestre1_inicio=HOJE - timedelta(days=200),
            trimestre1_fim=HOJE - timedelta(days=140),
            trimestre2_inicio=HOJE - timedelta(days=130),
            trimestre2_fim=HOJE - timedelta(days=70),
            trimestre3_inicio=HOJE - timedelta(days=60),
            trimestre3_fim=HOJE + timedelta(days=10),
        )
    )
    portugues = Disciplina(escola_id=escola.id, nome="Português")
    matematica = Disciplina(escola_id=escola.id, nome="Matemática")
    ingles = Disciplina(escola_id=escola.id, nome="Inglês", eh_especialista=True)
    session.add_all([portugues, matematica, ingles])
    usuario = fabrica.usuario(escola, papel=PapelUsuario.professor)
    regente = Professor(escola_id=escola.id, nome="Maria", usuario_id=usuario.id)
    especialista = Professor(escola_id=escola.id, nome="John")
    session.add_all([regente, especialista])
    session.commit()
    session.add_all(
        [
            Atribuicao(escola_id=escola.id, professor_id=regente.id, disciplina_id=portugues.id, turma="5A"),
            Atribuicao(escola_id=escola.id, professor_id=regente.id, disciplina_id=matematica.id, turma="5A"),
            Atribuicao(escola_id=escola.id, professor_id=especialista.id, disciplina_id=ingles.id, turma="5A"),
        ]
    )
    # Ana: 2 faltas de dia inteiro (valem para Português e Matemática) + 1 de Inglês.
    for dias, disciplina_id in [(5, None), (100, None), (5, ingles.id)]:
        session.add(
            RegistroFalta(
                aluno_id=ana.id, escola_id=escola.id, disciplina_id=disciplina_id,
                data=HOJE - timedelta(days=dias), registrado_por_usuario_id=usuario.id,
            )
        )
    agora = datetime.utcnow()
    for tipo, descricao, por_usuario in [
        (TipoRegistro.infracao, "Conversa", True),
        (TipoRegistro.infracao, "Atraso", True),
        (TipoRegistro.merito, "Ajudou colega", True),
        (TipoRegistro.merito, DESCRICAO_MERITO_TURMA, True),  # mérito da turma: fora do resumo
        (TipoRegistro.merito, "RECUPERAÇÃO AUTOMÁTICA DE PONTOS", False),  # automático: fora
    ]:
        session.add(
            RegistroDisciplinar(
                aluno_id=ana.id, tipo=tipo, descricao=descricao, peso=1, data_hora=agora - timedelta(days=3),
                registrado_por_usuario_id=usuario.id if por_usuario else None,
            )
        )
    session.commit()

    resposta = client.get("/boletim-anual-turma?turma=5A", headers=fabrica.headers(usuario))
    assert resposta.status_code == 200
    boletins = resposta.json()
    assert [b["aluno_nome"] for b in boletins] == ["Ana", "Bia"]

    boletim_ana = boletins[0]
    por_nome = {d["disciplina_nome"]: d for d in boletim_ana["disciplinas"]}
    assert por_nome["Português"]["professor_nome"] == "Maria"
    assert por_nome["Português"]["faltas_compartilhadas"] is True
    assert por_nome["Português"]["total_faltas"] == 2
    assert por_nome["Matemática"]["total_faltas"] == 2
    assert por_nome["Inglês"]["faltas_compartilhadas"] is False
    assert por_nome["Inglês"]["total_faltas"] == 1
    # A falta do dia conta uma vez só no total do ano, não uma por disciplina do regente.
    assert boletim_ana["total_faltas_ano"] == 3
    assert boletim_ana["resumo_disciplinar"]["infracoes"] == 2
    assert boletim_ana["resumo_disciplinar"]["meritos"] == 1
    assert boletim_ana["matricula"]

    assert boletins[1]["total_faltas_ano"] == 0

    # O boletim de um aluno só dá o mesmo resultado que o da turma.
    individual = client.get(f"/boletim-anual?turma=5A&aluno_id={ana.id}", headers=fabrica.headers(usuario)).json()
    assert individual == boletim_ana


def test_boletim_final_exige_trimestres_configurados(client, fabrica):
    escola = fabrica.escola()
    turma = fabrica.turma(escola)
    fabrica.aluno(escola, turma)
    usuario = fabrica.usuario(escola)
    resposta = client.get("/boletim-anual-turma?turma=5A", headers=fabrica.headers(usuario))
    assert resposta.status_code == 400
