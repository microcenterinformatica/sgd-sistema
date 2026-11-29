import pytest

from app.services.arredondamento import arredondar_nota


@pytest.mark.parametrize(
    "nota, esperado",
    [
        (5.0, 5.0),
        (5.02, 5.0),  # só a 1ª casa decimal conta
        (5.09, 5.0),
        (5.1, 5.5),
        (5.4, 5.5),
        (5.5, 5.5),
        (5.6, 6.0),
        (5.83, 6.0),
        (5.99, 6.0),
        (6.0, 6.0),
        (0.0, 0.0),
        (0.85, 1.0),
        (9.6, 10.0),
        (10.0, 10.0),
        (0.1 + 0.2 + 4.8, 5.5),  # 5,1 em ponto flutuante (5,1000000000000005)
        (5.1 - 1e-12, 5.5),  # 5,0999999999 também é 5,1
    ],
)
def test_arredonda_para_cima_de_meio_em_meio(nota, esperado):
    assert arredondar_nota(nota) == esperado


def test_boletim_anual_arredonda_trimestres_e_media_e_aprova(client, fabrica, session):
    from datetime import date

    from app.models.atividade import Atividade, TipoAtividade
    from app.models.categoria_atividade import CategoriaAtividade
    from app.models.configuracao_periodo import ConfiguracaoPeriodo
    from app.models.disciplina import Disciplina
    from app.models.lancamento import Lancamento

    escola = fabrica.escola()
    turma = fabrica.turma(escola)
    aluno = fabrica.aluno(escola, turma)
    headers = fabrica.headers(fabrica.usuario(escola))
    session.add(
        ConfiguracaoPeriodo(
            escola_id=escola.id,
            trimestre1_inicio=date(2026, 2, 1), trimestre1_fim=date(2026, 4, 30),
            trimestre2_inicio=date(2026, 5, 1), trimestre2_fim=date(2026, 8, 31),
            trimestre3_inicio=date(2026, 9, 1), trimestre3_fim=date(2026, 12, 20),
        )
    )
    disciplina = Disciplina(escola_id=escola.id, nome="Matemática")
    session.add(disciplina)
    session.commit()
    categoria = CategoriaAtividade(escola_id=escola.id, disciplina_id=disciplina.id, nome="Provas", peso=10)
    session.add(categoria)
    session.commit()

    # Trimestres 5,6 → 6 · 5,3 → 5,5 · 5,83 → 6. Média (6 + 5,5 + 6) / 3 = 5,83 → 6: aprovado.
    notas = {date(2026, 3, 10): 5.6, date(2026, 6, 10): 5.3, date(2026, 10, 10): 5.83}
    for dia, nota in notas.items():
        atividade = Atividade(
            escola_id=escola.id, disciplina_id=disciplina.id, turma=turma.nome, titulo="Prova",
            tipo=TipoAtividade.prova, categoria_id=categoria.id, data=dia,
        )
        session.add(atividade)
        session.commit()
        session.add(Lancamento(atividade_id=atividade.id, aluno_id=aluno.id, nota=nota))
    session.commit()

    r = client.get(f"/boletim-anual?turma={turma.nome}&aluno_id={aluno.id}", headers=headers)
    assert r.status_code == 200, r.text
    [disc] = r.json()["disciplinas"]
    assert [(t["nota_calculada"], t["nota_final"]) for t in disc["trimestres"]] == [(5.6, 6.0), (5.3, 5.5), (5.83, 6.0)]
    assert disc["media_calculada"] == 5.83
    assert disc["media_final"] == 6.0
    assert disc["aprovado"] is True
