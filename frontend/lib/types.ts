export type Papel = "admin_escola" | "coordenacao" | "professor";

export interface Usuario {
  id: number;
  escola_id: number;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
}

export interface Aluno {
  id: number;
  escola_id: number;
  nome: string;
  matricula: string;
  turma: string | null;
  numero_chamada: number | null;
  whatsapp_responsavel: string | null;
  observacoes_condutas: string | null;
  pontos_atuais: number;
  data_ultima_infracao: string | null;
  data_ultima_recuperacao: string | null;
}

export interface RegraInfracao {
  id: number;
  escola_id: number;
  descricao: string;
  peso: number;
  ativo: boolean;
}

export interface Punicao {
  id: number;
  escola_id: number;
  descricao: string;
  pontuacao_minima: number;
  ativo: boolean;
}

export interface Professor {
  id: number;
  escola_id: number;
  nome: string;
  usuario_id: number | null;
}

export type TipoRegistro = "infracao" | "merito";

export interface RegistroDisciplinar {
  id: number;
  aluno_id: number;
  tipo: TipoRegistro;
  regra_id: number | null;
  descricao: string;
  peso: number;
  data_hora: string;
  observacao: string | null;
  professor_id: number | null;
  registrado_por_usuario_id: number | null;
  professor_nome: string | null;
}

export interface AlunoAlerta {
  aluno_id: number;
  aluno_nome: string;
  turma: string | null;
  pontos_atuais: number;
  punicao_atual: string | null;
  proxima_punicao: string | null;
  pontos_faltantes: number | null;
}

export interface AlunoFaltouHoje {
  aluno_id: number;
  aluno_nome: string;
  turma: string | null;
  disciplinas: string[];
  whatsapp_link: string | null;
}

export interface PainelResumo {
  escopo: "total" | "turmas";
  turmas: string[];
  total_alunos: number;
  ocorrencias_mes: number;
  pontos_merito_mes: number;
  alunos_alerta: AlunoAlerta[];
  recentes: (RegistroDisciplinar & { aluno_nome: string })[];
  faltas_hoje: AlunoFaltouHoje[];
}

export interface RegistroDisciplinarResponse {
  registro: RegistroDisciplinar;
  pontos_atuais: number;
  whatsapp_link: string | null;
}

export interface RegistroMeritoTurmaResponse {
  turma: string;
  total_alunos: number;
}

export type TipoAtividade = "prova" | "atividade";

export interface Atividade {
  id: number;
  escola_id: number;
  professor_id: number | null;
  disciplina_id: number;
  turma: string | null;
  titulo: string;
  tipo: TipoAtividade;
  categoria_id: number;
  categoria_nome: string;
  categoria_peso: number;
  data: string;
  data_entrega: string | null;
  ativo: boolean;
  total_lancamentos: number;
}

export type TipoCategoria = "manual" | "conduta";

export interface CategoriaAtividade {
  id: number;
  disciplina_id: number;
  nome: string;
  peso: number;
  ativo: boolean;
  tipo: TipoCategoria;
  desconto_por_ponto: number | null;
}

export interface Disciplina {
  id: number;
  escola_id: number;
  nome: string;
  ativo: boolean;
  eh_especialista: boolean;
}

export type SegmentoTurma = "fundamental_1" | "fundamental_2";

export interface Turma {
  id: number;
  escola_id: number;
  nome: string;
  ativo: boolean;
  segmento: SegmentoTurma;
}

export interface AnoLetivo {
  id: number;
  escola_id: number;
  ano: number;
  data_inicio: string | null;
  data_fim: string | null;
  situacao: string;
}

export interface ProfessorResumo {
  id: number;
  nome: string;
}

export interface AtribuicaoRead {
  id: number;
  professor_id: number;
  professor_nome: string;
  disciplina_id: number;
  disciplina_nome: string;
  turma: string;
}

export interface TurmaDisciplinaPermitida {
  turma: string;
  disciplina_id: number;
  disciplina_nome: string;
}

export interface MinhasAtribuicoesRead {
  acesso_total: boolean;
  combinacoes: TurmaDisciplinaPermitida[];
}

export interface AlunoResumo {
  id: number;
  nome: string;
  matricula: string;
  turma: string | null;
  numero_chamada: number | null;
}

export interface LancamentoItem {
  aluno_id: number;
  nota?: number | null;
  fez?: boolean | null;
  entregue_em?: string | null;
  observacao?: string | null;
}

export interface FaltaResumoItem {
  aluno_id: number;
  aluno_nome: string;
  total_faltas: number;
}

export interface FaltaRead {
  id: number;
  aluno_id: number;
  disciplina_id: number | null;
  data: string;
  justificada: boolean;
  observacao: string | null;
}

export interface AtividadeNaoEntregueRead {
  aluno_id: number;
  atividade_titulo: string;
  disciplina_nome: string;
  tipo: TipoAtividade;
  data: string;
}

export interface IndicadorMensal {
  aluno_id: number;
  aluno_nome: string;
  turma: string | null;
  ano_mes: string;
  qtd_faltas_injustificadas: number;
  qtd_infracoes: number;
  peso_infracoes: number;
  qtd_atividades_propostas: number;
  qtd_atividades_nao_entregues: number;
  pct_nao_entrega: number | null;
  nota_media: number | null;
}

export interface ChamadaAlunoStatus {
  aluno_id: number;
  aluno_nome: string;
  matricula: string;
  numero_chamada: number | null;
  ausente: boolean;
  justificada: boolean;
  observacao: string | null;
}

export interface ChamadaRead {
  turma: string;
  disciplina_id: number;
  data: string;
  conteudo: string | null;
  alunos: ChamadaAlunoStatus[];
}

export interface ConteudoAulaRead {
  id: number;
  turma: string;
  disciplina_id: number;
  data: string;
  conteudo: string;
}

export interface AtividadeResumoItem {
  aluno_id: number;
  aluno_nome: string;
  total_atividades: number;
  total_fez: number;
  percentual: number;
}

export interface AlunoPendenteRead {
  aluno_id: number;
  aluno_nome: string;
}

export interface AtividadePendenciaRead {
  atividade_id: number;
  atividade_titulo: string;
  tipo: TipoAtividade;
  data: string;
  data_entrega: string | null;
  alunos_pendentes: AlunoPendenteRead[];
}

export interface LancamentoRead {
  id: number;
  atividade_id: number;
  aluno_id: number;
  nota: number | null;
  fez: boolean | null;
  entregue_em: string | null;
  no_prazo: boolean | null;
  observacao: string | null;
  aluno_nome: string | null;
}

export interface ConfiguracaoPeriodo {
  trimestre1_inicio: string | null;
  trimestre1_fim: string | null;
  trimestre2_inicio: string | null;
  trimestre2_fim: string | null;
  trimestre3_inicio: string | null;
  trimestre3_fim: string | null;
}

export interface Escola {
  nome: string;
}

export interface ConfiguracaoRanking {
  peso_falta: number;
  peso_nao_entrega: number;
  valor_veracom_base: number;
  nome_moeda: string;
}

export interface ConfiguracaoRecuperacao {
  ativo: boolean;
  dias_para_recuperacao: number;
  pontos_recuperacao: number;
}

export interface RankingItem {
  aluno_id: number;
  aluno_nome: string;
  turma: string | null;
  total_merito: number;
  total_infracao: number;
  faltas_nao_justificadas: number;
  atividades_nao_entregues: number;
  pontuacao: number;
}

export interface BoletimGrupoPeso {
  categoria: string;
  peso: number;
  quantidade_atividades: number;
  media: number;
  pontos: number;
  automatica: boolean;
  quantidade_ocorrencias: number;
}

export interface BoletimAluno {
  aluno_id: number;
  aluno_nome: string;
  grupos: BoletimGrupoPeso[];
  peso_total: number;
  nota_calculada: number;
  nota_final: number;
  nota_ajustada: number | null;
  ajuste_motivo: string | null;
  ajuste_id: number | null;
  total_faltas: number;
  faltas_justificadas: number;
}

export interface BoletimTrimestre {
  trimestre: number;
  data_inicio: string | null;
  data_fim: string | null;
  grupos: BoletimGrupoPeso[];
  peso_total: number;
  nota_calculada: number;
  nota_final: number;
  nota_ajustada: number | null;
  ajuste_motivo: string | null;
  ajuste_id: number | null;
  total_faltas: number;
  faltas_justificadas: number;
}

export interface BoletimDisciplinaAnual {
  disciplina_id: number;
  disciplina_nome: string;
  trimestres: BoletimTrimestre[];
  media_calculada: number;
  media_final: number;
  aprovado: boolean;
  total_faltas: number;
  professor_nome: string | null;
  /** Fundamental 1, disciplinas do regente: a falta é do dia e se repete em todas elas. */
  faltas_compartilhadas: boolean;
}

export interface ResumoDisciplinarAno {
  infracoes: number;
  meritos: number;
  pontos_atuais: number;
}

export interface BoletimAnualAluno {
  aluno_id: number;
  aluno_nome: string;
  matricula: string | null;
  disciplinas: BoletimDisciplinaAnual[];
  /** Faltas do ano, sem repetir a falta do dia do regente em cada disciplina dele. */
  total_faltas_ano: number;
  resumo_disciplinar: ResumoDisciplinarAno | null;
}

export interface LancamentoAlunoRead {
  id: number;
  atividade_id: number;
  atividade_titulo: string;
  atividade_tipo: TipoAtividade;
  atividade_turma: string | null;
  disciplina_id: number;
  disciplina_nome: string;
  atividade_data: string;
  atividade_data_entrega: string | null;
  nota: number | null;
  fez: boolean | null;
  entregue_em: string | null;
  no_prazo: boolean | null;
  observacao: string | null;
}

export interface RelatorioPedagogicoRead {
  id: number;
  aluno_id: number;
  ano: number;
  trimestre: number;
  turma: string;
  texto: string;
  autor_nome: string | null;
  atualizado_em: string;
}

export interface RelatorioPedagogicoAluno {
  aluno_id: number;
  aluno_nome: string;
  numero_chamada: number | null;
  relatorio: RelatorioPedagogicoRead | null;
}

export interface RelatorioPedagogicoTurma {
  turma: string;
  ano: number;
  trimestre: number;
  data_inicio: string;
  data_fim: string;
  pode_editar: boolean;
  alunos: RelatorioPedagogicoAluno[];
}

export interface DesempenhoDisciplina {
  disciplina_id: number;
  disciplina_nome: string;
  grupos: BoletimGrupoPeso[];
  nota_calculada: number;
  nota_final: number;
  nota_ajustada: number | null;
  total_faltas: number;
  faltas_justificadas: number;
}

export interface FaltasPorOrigem {
  origem: string;
  total: number;
  justificadas: number;
}

export interface DesempenhoAluno {
  aluno_id: number;
  aluno_nome: string;
  numero_chamada: number | null;
  disciplinas: DesempenhoDisciplina[];
  faltas_total: number;
  faltas_justificadas: number;
  faltas_por_origem: FaltasPorOrigem[];
}

export interface OcorrenciaHistorico {
  data_hora: string;
  tipo: "infracao" | "merito";
  descricao: string;
  peso: number;
  professor_nome: string | null;
  observacao: string | null;
}

export interface FaltaHistorico {
  data: string;
  justificada: boolean;
  origem: string;
}

export interface NaoEntregueHistorico {
  disciplina_nome: string;
  titulo: string;
  data: string;
}

export interface HistoricoAluno {
  aluno_id: number;
  ocorrencias: OcorrenciaHistorico[];
  faltas: FaltaHistorico[];
  nao_entregues: NaoEntregueHistorico[];
}
