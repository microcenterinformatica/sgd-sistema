from datetime import date, datetime, timedelta

import pytest
from sqlmodel import select

from app.models.atribuicao import Atribuicao
from app.models.categoria_atividade import CategoriaAtividade, TipoCategoria
from app.models.configuracao_periodo import ConfiguracaoPeriodo
from app.models.disciplina import Disciplina
from app.models.professor import Professor
from app.models.registro_falta import RegistroFalta
from app.models.registro_disciplinar import RegistroDisciplinar, TipoRegistro
from app.models.usuario import PapelUsuario

HOJE = date.today()


@pytest.fixture()
def cenario(client, fabrica, session):
    escola = fabrica.escola()
    turma = fabrica.turma(escola)
    outra_turma = fabrica.turma(escola, nome="5B")
    aluno = fabrica.aluno(escola, turma, nome="Davi Teste")
    aluno_outra = fabrica.aluno(escola, outra_turma)

    # 2º trimestre em andamento (começou há 30 dias); 3º ainda não começou.
    session.add(
        ConfiguracaoPeriodo(
            escola_id=escola.id,
            trimestre1_inicio=HOJE - timedelta(days=120),
            trimestre1_fim=HOJE - timedelta(days=60),
            trimestre2_inicio=HOJE - timedelta(days=30),
            trimestre2_fim=HOJE + timedelta(days=30),
            trimestre3_inicio=HOJE + timedelta(days=40),
            trimestre3_fim=HOJE + timedelta(days=90),
        )
    )
    disciplina = Disciplina(escola_id=escola.id, nome="Português")
    session.add(disciplina)
    session.commit()

    usuario_prof = fabrica.usuario(escola, papel=PapelUsuario.professor)
    professor = Professor(escola_id=escola.id, nome="Profa", usuario_id=usuario_prof.id)
    session.add(professor)
    session.commit()
    session.add(Atribuicao(escola_id=escola.id, professor_id=professor.id, disciplina_id=disciplina.id, turma="5A"))
    session.add(
        CategoriaAtividade(
            escola_id=escola.id, professor_id=professor.id, disciplina_id=disciplina.id,
            nome="Comportamento", peso=1, tipo=TipoCategoria.conduta, desconto_por_ponto=0.5,
        )
    )
    # Infração de peso 3 lançada por uma pessoa, dentro do 2º trimestre.
    session.add(
        RegistroDisciplinar(
            aluno_id=aluno.id, tipo=TipoRegistro.infracao, descricao="Conversa", peso=3,
            data_hora=datetime.utcnow() - timedelta(days=1), registrado_por_usuario_id=usuario_prof.id,
        )
    )
    session.commit()

    class Cenario:
        pass

    c = Cenario()
    c.escola_id = escola.id
    c.usuario_prof_id = usuario_prof.id
    c.aluno_id = aluno.id
    c.aluno_outra_id = aluno_outra.id
    c.prof = fabrica.headers(usuario_prof)
    c.coord = fabrica.headers(fabrica.usuario(escola, papel=PapelUsuario.coordenacao))
    c.admin = fabrica.headers(fabrica.usuario(escola, papel=PapelUsuario.admin_escola))
    c.ano = (HOJE - timedelta(days=30)).year
    return c


def test_professora_escreve_e_coordenacao_le(client, cenario):
    r = client.put(
        "/relatorios-pedagogicos",
        json={"aluno_id": cenario.aluno_id, "trimestre": 2, "texto": "  Davi lê com fluência.\n\nSegundo parágrafo.  "},
        headers=cenario.prof,
    )
    assert r.status_code == 200, r.text
    assert r.json()["texto"] == "Davi lê com fluência.\n\nSegundo parágrafo."
    assert r.json()["ano"] == cenario.ano

    lista = client.get("/relatorios-pedagogicos?turma=5A&trimestre=2", headers=cenario.coord).json()
    assert lista["pode_editar"] is False
    item = next(a for a in lista["alunos"] if a["aluno_id"] == cenario.aluno_id)
    assert item["relatorio"]["texto"].startswith("Davi lê")

    assert client.get("/relatorios-pedagogicos?turma=5A&trimestre=2", headers=cenario.prof).json()["pode_editar"]


def test_coordenacao_e_direcao_nao_escrevem(client, cenario):
    for headers in (cenario.coord, cenario.admin):
        r = client.put(
            "/relatorios-pedagogicos",
            json={"aluno_id": cenario.aluno_id, "trimestre": 2, "texto": "x"},
            headers=headers,
        )
        assert r.status_code == 403


def test_professora_nao_acessa_outra_turma(client, cenario):
    r = client.put(
        "/relatorios-pedagogicos",
        json={"aluno_id": cenario.aluno_outra_id, "trimestre": 2, "texto": "x"},
        headers=cenario.prof,
    )
    assert r.status_code == 403
    assert client.get("/relatorios-pedagogicos?turma=5B&trimestre=2", headers=cenario.prof).status_code == 403


def test_regravar_atualiza_e_texto_vazio_apaga(client, cenario):
    corpo = {"aluno_id": cenario.aluno_id, "trimestre": 1, "texto": "Primeira versão"}
    id1 = client.put("/relatorios-pedagogicos", json=corpo, headers=cenario.prof).json()["id"]
    corpo["texto"] = "Segunda versão"
    r = client.put("/relatorios-pedagogicos", json=corpo, headers=cenario.prof).json()
    assert r["id"] == id1 and r["texto"] == "Segunda versão"

    corpo["texto"] = "   "
    assert client.put("/relatorios-pedagogicos", json=corpo, headers=cenario.prof).json() is None
    lista = client.get("/relatorios-pedagogicos?turma=5A&trimestre=1", headers=cenario.prof).json()
    assert next(a for a in lista["alunos"] if a["aluno_id"] == cenario.aluno_id)["relatorio"] is None


def test_desempenho_traz_nota_de_conduta_do_boletim(client, cenario):
    r = client.get(
        f"/relatorios-pedagogicos/desempenho?turma=5A&trimestre=2&aluno_id={cenario.aluno_id}",
        headers=cenario.coord,
    )
    assert r.status_code == 200, r.text
    [aluno] = r.json()
    assert aluno["aluno_nome"] == "Davi Teste"
    [disciplina] = aluno["disciplinas"]
    assert disciplina["disciplina_nome"] == "Português"
    [grupo] = disciplina["grupos"]
    # 10 - 3 pontos × 0,5 = 8,5 → 0,85 de 1 ponto.
    assert grupo["automatica"] is True
    assert grupo["media"] == 8.5
    assert grupo["pontos"] == 0.85
    assert disciplina["nota_calculada"] == 0.85
    assert disciplina["nota_final"] == 1.0  # arredondada de 0,5 em 0,5, para cima


def test_faltas_do_trimestre_contam_uma_vez_cada(client, cenario, session):
    escola_id, usuario_id = cenario.escola_id, cenario.usuario_prof_id
    ingles = Disciplina(escola_id=escola_id, nome="Inglês", eh_especialista=True)
    session.add(ingles)
    session.commit()
    for dias, disciplina_id, justificada in [
        (2, None, False),  # chamada diária
        (3, None, True),  # chamada diária, justificada
        (2, ingles.id, False),  # aula de especialista no mesmo dia
        (45, None, False),  # fora do 2º trimestre
    ]:
        session.add(
            RegistroFalta(
                aluno_id=cenario.aluno_id, escola_id=escola_id, disciplina_id=disciplina_id,
                data=HOJE - timedelta(days=dias), justificada=justificada, registrado_por_usuario_id=usuario_id,
            )
        )
    session.commit()

    [aluno] = client.get(
        f"/relatorios-pedagogicos/desempenho?turma=5A&trimestre=2&aluno_id={cenario.aluno_id}",
        headers=cenario.coord,
    ).json()
    assert aluno["faltas_total"] == 3
    assert aluno["faltas_justificadas"] == 1
    assert aluno["faltas_por_origem"] == [
        {"origem": "Chamada diária", "total": 2, "justificadas": 1},
        {"origem": "Inglês", "total": 1, "justificadas": 0},
    ]


def test_historico_do_trimestre_agrupa_ocorrencias_faltas_e_nao_entregues(client, cenario, session):
    from app.models.atividade import Atividade, TipoAtividade
    from app.models.lancamento import Lancamento

    escola_id = cenario.escola_id
    # Bônus automático do sistema (sem registrado_por) não entra, igual à nota de Comportamento.
    session.add(
        RegistroDisciplinar(
            aluno_id=cenario.aluno_id, tipo=TipoRegistro.merito, descricao="Bônus", peso=-1,
            data_hora=datetime.utcnow() - timedelta(days=2),
        )
    )
    session.add(
        RegistroFalta(
            aluno_id=cenario.aluno_id, escola_id=escola_id, data=HOJE - timedelta(days=3), justificada=True,
            registrado_por_usuario_id=cenario.usuario_prof_id,
        )
    )
    disciplina = session.exec(select(Disciplina).where(Disciplina.escola_id == escola_id)).first()
    categoria = CategoriaAtividade(escola_id=escola_id, disciplina_id=disciplina.id, nome="Tarefa", peso=1)
    session.add(categoria)
    session.commit()
    for dias, titulo in [(5, "Tarefa no trimestre"), (70, "Tarefa do 1º trimestre")]:
        atividade = Atividade(
            escola_id=escola_id, disciplina_id=disciplina.id, turma="5A", titulo=titulo,
            tipo=TipoAtividade.atividade, categoria_id=categoria.id, data=HOJE - timedelta(days=dias),
        )
        session.add(atividade)
        session.commit()
        session.add(Lancamento(atividade_id=atividade.id, aluno_id=cenario.aluno_id, fez=False))
    session.commit()

    r = client.get(
        f"/relatorios-pedagogicos/historico?turma=5A&trimestre=2&aluno_id={cenario.aluno_id}", headers=cenario.coord
    )
    assert r.status_code == 200, r.text
    [h] = r.json()
    assert [(o["tipo"], o["descricao"], o["peso"], o["professor_nome"]) for o in h["ocorrencias"]] == [
        # Sem professor vinculado, aparece quem registrou (o usuário da professora, "Teste").
        ("infracao", "Conversa", 3, "Teste")
    ]
    assert [(f["justificada"], f["origem"]) for f in h["faltas"]] == [(True, "Chamada diária")]
    assert [(n["disciplina_nome"], n["titulo"]) for n in h["nao_entregues"]] == [("Português", "Tarefa no trimestre")]
    # Professora de outra turma não vê.
    assert client.get("/relatorios-pedagogicos/historico?turma=5B&trimestre=2", headers=cenario.prof).status_code == 403
