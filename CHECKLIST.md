# Checklist de Desenvolvimento — SGE/SGD

Legenda: `[x]` feito · `[ ]` a fazer · `[~]` em andamento · 🚀 em produção · 💻 só local

---

## 🔧 Mudança atual

### Boletim final (modelo da escola, melhorado) — 08/12
**Objetivo:** Consultas > Boletim: 3 trimestres com notas e faltas por disciplina, resultado automático, assinaturas e turma toda em 1 PDF
- [x] Combinar regra/tela com o usuário
- [x] Backend (professor, endpoint da turma) + testes
- [x] Frontend (PDF + botões)
- [~] Testar local (testes automáticos ok; falta conferir na tela)
- [x] Commit
- [ ] Push / deploy (Render + Vercel) + conferir em produção

### Relatório pedagógico: disciplinas em ordem fixa — 29/11
**Objetivo:** Português, Matemática, C. Humanas, C. Natureza (demais depois, em ordem alfabética), igual ao relatório da turma
- [x] Combinar com o usuário
- [x] Frontend (ordem compartilhada pelos dois relatórios, `lib/ordem-disciplinas.ts`)
- [x] Testar local
- [ ] Commit + push / deploy + conferir

### Histórico: "mostrar observações" marcado por padrão — 29/11
- [x] Frontend (padrão marcado)
- [ ] Commit + push / deploy + conferir

### Histórico disciplinar opcional no relatório pedagógico — 29/11
**Objetivo:** quadradinho "Incluir histórico disciplinar" → folha extra do trimestre agrupada: ocorrências, faltas, não entregues por disciplina
- [x] Combinar com o usuário (só o trimestre; agrupado por tipo; professor e observação opcionais, a professora escolhe)
- [x] Backend (endpoint do histórico do trimestre) + testes
- [x] Frontend (opções + folha extra no PDF)
- [x] Testar local (PDF com dados locais; pior caso = 2 folhas extras)
- [ ] Commit + push / deploy + conferir

### Relatório pedagógico: só a nota final — 29/11
**Objetivo:** no PDF, "Nota 6" sem "(calculada 5,83)" nem "(ajustada…)"
- [x] Combinar com o usuário
- [x] Frontend (PDF): "Nota 8,0"
- [x] Testar local
- [ ] Commit + push / deploy + conferir

### Relatório da turma (A4 paisagem) — 28/11
**Objetivo:** em Consultas › Boletim, tabela da turma no trimestre: Nº, aluno, Português, Faltas, Matemática, C. Humanas, C. Natureza + PDF
- [x] Combinar com o usuário (faltas logo após Português; dentro da aba Boletim)
- [x] Backend (nome e nº de chamada no desempenho)
- [x] Frontend (tabela + PDF paisagem; 22 alunos em 1 folha)
- [x] Testar local
- [ ] Commit
- [ ] Push / deploy + conferir

### Arredondamento de notas (0,5 em 0,5, para cima) — 28/11
**Objetivo:** nota do trimestre e média anual sobem para o próximo 0,5 (só a 1ª casa decimal conta)
- [x] Combinar regra com o usuário (5,02→5 · 5,1→5,5 · 5,6→6; trimestre + média anual; aprovação usa a arredondada; ajuste manual não arredonda)
- [x] Backend (boletim) + testes (17 novos)
- [x] Frontend (mostrar "calculada X" quando arredondar; boletim, turma, relatório pedagógico)
- [x] Testar local
- [ ] Commit
- [ ] Push / deploy + conferir

### Relatório pedagógico em 1 folha A4 — 28/11
**Objetivo:** relatório comum caber numa folha
- [x] Cabeçalho compacto, tabela e faltas menores, assinaturas lado a lado, texto justificado; letra diminui até 9 se precisar
- [x] Testar local (relatório real de 7 parágrafos coube em 1 folha)
- [ ] Commit
- [ ] Push / deploy (só frontend, sem migração) + conferir

### Observações Pedagógicas (relatório por trimestre) — 28/11
**Objetivo:** professora escreve relatório por aluno/trimestre; PDF com notas do boletim
- [x] Combinar regra/tela com o usuário (abaixo de Consultas; professora escreve, coord./admin leem; sem combinados; faltas do trimestre entre desempenho e texto)
- [x] Backend (modelo / migração / endpoint) + 6 testes
- [x] Frontend (tela + PDF)
- [x] Testar local (migração aplicada no banco local)
- [ ] Commit
- [ ] Backup do banco de produção
- [ ] Migração em produção (cadeia de notas) + conferir
- [ ] Push / deploy + conferir em produção

### Repositório GitHub privado — 25/11
**Objetivo:** fechar o código sem quebrar o deploy
- [x] Histórico conferido: sem senhas de produção, telefones ou nomes completos (só 1 primeiro nome no CHECKLIST)
- [ ] Render e Vercel com acesso ao repositório (apps do GitHub)
- [ ] Tornar privado
- [ ] Push de teste + conferir deploy

### Certificado de aluno mais disciplinado — 25/11
**Objetivo:** PDF com certificado do 1º ao 5º da turma (total de Veracoins), no Patrimônio Disciplinar
- [x] Combinar critério, turma, período e assinaturas com o usuário
- [x] Frontend (botão, conferência dos nomes e PDF)
- [x] Testar local (empates, nomes longos)
- [x] Aprovação do usuário + commit
- [ ] Push (Vercel) + conferir em produção

<!--
### <Nome da mudança> — <data>
**Objetivo:** <1 linha>
- [ ] Combinar regra/tela com o usuário
- [ ] Backend (modelo / migração / endpoint)
- [ ] Frontend (tela)
- [ ] Testar local
- [ ] Commit
- [ ] Backup do banco de produção
- [ ] Migração em produção + conferir
- [ ] Push / deploy (Render + Vercel) + conferir em produção
-->

---

## ⏳ Pendente

- [ ] Antes de religar a recuperação automática (desligada de propósito): evitar que aplique os ciclos atrasados
- [~] **Indicadores locais (BI nativo)**: código não commitado na branch `feature/indicadores-locais` 💻
- [ ] Marcar turmas reais (1B, 2B, 5A) como Fundamental 1 ou 2 (checar faltas antes)
- [ ] Fix de código do `search_path` do pooler Neon (hoje resolvido só por configuração)
- [ ] Filtro de período no Ranking (bimestre/trimestre/ano)
- [ ] Telas de consulta de anos letivos anteriores
- [ ] Refatorar `turma` texto → `turma_id` (só se precisar das telas históricas)

---

## ✅ Já feito (resumo, de 24/08 a 25/11/2026)

**Base do sistema** 🚀
- [x] Backend FastAPI + PostgreSQL e frontend Next.js, multi-escola, com login e papéis
- [x] Disciplina e notas unificados em um só sistema
- [x] Hospedagem no Render + Neon + Vercel, com script de backup do banco
- [x] Instalável como app no celular/PC (PWA)
- [x] Nome da escola e da moeda de mérito configuráveis por escola
- [x] Ano letivo com histórico de turma e isolamento entre escolas

**Cadastros** 🚀
- [x] Turmas (com segmento Fundamental 1/2), alunos, professores, regras e condutas editáveis
- [x] Aluno com histórico não pode ser excluído; registros individuais podem

**Disciplina** 🚀
- [x] Extrato de Veracoins em Consultas: conta do aluno, turma toda e PDFs (25/11, `55dfcd2`, `d6a5dbf`)
- [x] Lista da turma na Consulta de Saldo, com impressão A4 (25/11, `2c48be9`)
- [x] Verso novo do cartão do 5A (escola, Prefeitura e equipe) e logo Veracoin na frente (25/11, `99f9c06`)
- [x] Só o admin altera/exclui mérito, com aviso de saldo negativo na feirinha (25/11, `b5d8ed3`)
- [x] Excluir/editar registro não infla mais pontos; 14 alunos acertados e conferidos em produção (25/11, `7b7cbf8`)
- [x] Banco da feirinha: cartão com QR, Caixa, Consulta de Saldo com extrato e Cartões (22/11, `bb8fa26`)
- [x] Recuperação automática conta dias de aula + bônus de bom comportamento
- [x] Registro de indisciplina/mérito com edição de data/hora (só admin/coordenação)
- [x] Mérito em lote para a turma
- [x] Recuperação automática de pontos configurável
- [x] Painel com alertas de conduta e faltas do dia
- [x] Professor só registra ocorrência nas suas turmas
- [x] Histórico Disciplinar ordenado por pontos, com opção de agrupar
- [x] Terminologia ajustada: "infração" → "indisciplina", "punição" → "conduta", SGD → SGE

**Patrimônio Disciplinar (Ranking)** 🚀
- [x] Fórmula justa (desconta faltas e não entregas), desempate compartilhado
- [x] Moeda Veracom: desenho, total, cotação em R$ configurável, visão por turma

**Notas e frequência** 🚀
- [x] Atividades com categorias, filtros e badge "Registrado"
- [x] Pendências de entrega por atividade
- [x] Chamada: falta única por dia no Fundamental 1 (exceto disciplina especialista)
- [x] Ajuste manual da nota final do trimestre
- [x] **Nota de Conduta automática** (23/10): categoria que começa em 10 por trimestre e desconta pela indisciplina

**Consultas e relatórios** 🚀
- [x] Consultas em abas: Conteúdo, Frequência, Atividades, Histórico, Boletim, visão do aluno
- [x] PDFs: relatório disciplinar (com WhatsApp do responsável), Patrimônio por turma,
      conteúdo lecionado, boletim anual em grade por trimestre
- [x] Exportação inicial para Excel (BI)

**Correções de tela**: menu mobile, rolagem horizontal, diálogos sobrepondo o X, botões no celular 🚀
