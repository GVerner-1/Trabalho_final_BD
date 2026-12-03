// Dados de exemplo só para visualizar as telas. Os nomes dos campos seguem as colunas do banco;
// quando houver back end, troque estas constantes por chamadas à API.
const TIMES = [
  { id: 1, nome: 'Atlética Ciência da Computação', sigla: 'CCO', curso: 'Ciência da Computação' },
  { id: 2, nome: 'Atlética Agronomia', sigla: 'AGR', curso: 'Agronomia' },
  { id: 3, nome: 'Atlética Medicina Veterinária', sigla: 'MVE', curso: 'Medicina Veterinária' },
  { id: 4, nome: 'Atlética Engenharia Florestal', sigla: 'EFL', curso: 'Engenharia Florestal' },
  { id: 5, nome: 'Atlética Zootecnia', sigla: 'ZOO', curso: 'Zootecnia' },
  { id: 6, nome: 'Atlética Nutrição', sigla: 'NUT', curso: 'Nutrição' }
]
const timeDe = (idTime) => TIMES.find((t) => t.id === idTime)
const siglaDe = (idTime) => timeDe(idTime).sigla

const NOMES = ['Gabriel', 'Arthur', 'Danilo', 'Thiago', 'Caio', 'Igor', 'Enzo', 'João', 'Vinícius', 'Daniel']
const SOBRENOMES = ['Silva', 'Santos', 'Oliveira', 'Souza', 'Lima', 'Costa', 'Alves', 'Ribeiro']
const POSICOES_ELENCO = ['Goleiro', 'Fixo', 'Ala', 'Ala', 'Pivo']
const elenco = (idTime) => [1, 4, 7, 9, 10].map((numero_camisa, i) => {
  const n = idTime * 5 + i
  return {
    idAtleta: n, idTime, numero_camisa, posicao: POSICOES_ELENCO[i], matricula: `2026${String(n).padStart(5, '0')}`,
    nome: `${NOMES[n % 10]} ${SOBRENOMES[n % 8]} ${SOBRENOMES[(n + 3) % 8]}`
  }
})
const ATLETAS = TIMES.flatMap((t) => elenco(t.id))
const atletaDe = (idAtleta) => ATLETAS.find((a) => a.idAtleta === idAtleta)
const nomePosicao = (posicao) => (posicao === 'Pivo' ? 'Pivô' : posicao)

const EDICOES = [
  { id: 1, nome_torneio: 'Copa Universitária de Futsal', semestre_ano: '2026/2', data_inicio: '2026-11-02', data_fim: '2026-12-12', duracao_partida: 20, tipo_cronometro: 'Paralisado' },
  { id: 2, nome_torneio: 'Copa Universitária de Futsal', semestre_ano: '2026/1', data_inicio: '2026-03-02', data_fim: '2026-05-08', duracao_partida: 30, tipo_cronometro: 'Continuo' },
  { id: 3, nome_torneio: 'Liga Regional de Futsal', semestre_ano: '2025/2', data_inicio: '2025-08-18', data_fim: '2025-10-24', duracao_partida: 40, tipo_cronometro: 'Paralisado' }
]

const QUADRAS = ['Quadra UFES - Alegre', 'Quadra Coberta CCENS', 'Ginásio Municipal de Alegre']
const partida = (id, fase, idTime1, idTime2, dia, gols_time1, gols_time2, penaltis_time1 = null, penaltis_time2 = null) => ({
  id, idEdicao_torneio: 1, fase, idTime1, idTime2, gols_time1, gols_time2, penaltis_time1, penaltis_time2,
  data_hora: `2026-${dia}T${id % 2 ? '19' : '20'}:00`, quadra: QUADRAS[id % 3]
})
const PARTIDAS = [
  partida(1, 'Grupos', 1, 2, '11-02', 3, 1),
  partida(2, 'Grupos', 1, 3, '11-04', 4, 1),
  partida(3, 'Grupos', 2, 3, '11-09', 3, 0),
  partida(4, 'Grupos', 4, 5, '11-02', 2, 2),
  partida(5, 'Grupos', 4, 6, '11-04', 3, 1),
  partida(6, 'Grupos', 5, 6, '11-09', 2, 0),
  partida(7, 'Semifinal', 1, 5, '11-30', 2, 2, 4, 3),
  partida(8, 'Semifinal', 4, 2, '11-30', 1, 0),
  partida(9, 'Final', 1, 4, '12-12', 0, 0)
]

// Súmula só da partida 1 (CCO 3 × 1 AGR); as demais mostram a tela vazia.
const evento = (id, idAtleta, tipo_evento, periodo, minuto_jogo, motivo_ocorrencia = '', jogos_suspensao = 0, status_suspensao = 'Nao_aplicavel') => (
  { id, idPartida: 1, idAtleta, tipo_evento, periodo, minuto_jogo, motivo_ocorrencia, jogos_suspensao, status_suspensao }
)
const EVENTOS = [
  evento(1, 8, 'Gol', '1° Tempo', 4),
  evento(2, 13, 'Gol', '1° Tempo', 9),
  evento(3, 9, 'Gol', '2° Tempo', 3),
  evento(4, 8, 'Gol', '2° Tempo', 11),
  evento(5, 11, 'Cartao_Amarelo', '2° Tempo', 14, 'Entrada faltosa'),
  evento(6, 7, 'Cartao_Vermelho', '2° Tempo', 17, 'Jogo brusco grave', 1, 'Pendente')
]

const ARBITROS = [
  { id: 1, nome: 'Marcos Pereira Lima', cpf: '12345678909', telefone: '(28) 99123-4567' },
  { id: 2, nome: 'Renata Alves Costa', cpf: '98765432100', telefone: '(28) 99876-5432' },
  { id: 3, nome: 'Paulo Henrique Souza', cpf: '45678912300', telefone: '(28) 99234-1122' },
  { id: 4, nome: 'Aline Martins Ribeiro', cpf: '32165498700', telefone: '(28) 99345-6677' }
]

// Resultado da consulta de classificação (vitória = 3 pontos, empate = 1).
const linha = (grupo, idTime, j, v, e, d, gp, gc) => ({ grupo, idTime, j, v, e, d, gp, gc, sg: gp - gc, pts: v * 3 + e })
const CLASSIFICACAO = {
  1: [
    linha('Grupo A', 1, 2, 2, 0, 0, 7, 2), linha('Grupo A', 2, 2, 1, 0, 1, 4, 3), linha('Grupo A', 3, 2, 0, 0, 2, 1, 7),
    linha('Grupo B', 4, 2, 1, 1, 0, 5, 3), linha('Grupo B', 5, 2, 1, 1, 0, 4, 2), linha('Grupo B', 6, 2, 0, 0, 2, 1, 5)
  ]
}

// [idAtleta, gols] por edição.
const ARTILHARIA = { 1: [[8, 4], [13, 3], [9, 3], [23, 2], [28, 2]] }

// "Encerrada" = a data da partida já passou. Na integração, use o dado real do back end.
const encerrada = (p) => new Date(p.data_hora) <= new Date()
const confronto = (p) => (encerrada(p)
  ? `${siglaDe(p.idTime1)} ${p.gols_time1} × ${p.gols_time2} ${siglaDe(p.idTime2)}`
    + (p.penaltis_time1 == null ? '' : ` (pênaltis ${p.penaltis_time1} × ${p.penaltis_time2})`)
  : `${siglaDe(p.idTime1)} × ${siglaDe(p.idTime2)}`)
