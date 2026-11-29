from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import (
    alunos,
    anos_letivos,
    atividades,
    atribuicoes,
    auth,
    boletim,
    categorias,
    configuracao_periodo,
    disciplinas,
    escolas,
    faltas,
    feirinha,
    painel,
    professores,
    punicoes,
    ranking,
    recuperacao,
    regras,
    registros,
    relatorios_pedagogicos,
    turmas,
    usuarios,
)
from app.core.config import settings

app = FastAPI(title="SGE - Gestão da Convivência e Aprendizagem Escolar")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(usuarios.router)
app.include_router(alunos.router)
app.include_router(regras.router)
app.include_router(punicoes.router)
app.include_router(professores.router)
app.include_router(registros.router)
app.include_router(recuperacao.router)
app.include_router(disciplinas.router)
app.include_router(escolas.router)
app.include_router(turmas.router)
app.include_router(configuracao_periodo.router)
app.include_router(atribuicoes.router)
app.include_router(categorias.router)
app.include_router(atividades.router)
app.include_router(faltas.router)
app.include_router(boletim.router)
app.include_router(relatorios_pedagogicos.router)
app.include_router(ranking.router)
app.include_router(anos_letivos.router)
app.include_router(painel.router)
app.include_router(feirinha.router)


@app.get("/health")
def health():
    return {"status": "ok"}
