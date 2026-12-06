function montarComissao({EDICOES, TIMES, PARTIDAS, ARBITROS, ESCALAS, INSCRICOES, EVENTOS, confronto, atletaDe, siglaDe}) {
  const torneio = id => EDICOES.find(e => e.id === id)
  const jogo = id => PARTIDAS.find(p => p.id === id)
  const arbitro = id => ARBITROS.find(a => a.id === id)
  const funcoes = [['Arbitro_Principal','Árbitro principal'],['Arbitro_Auxiliar','Árbitro auxiliar'],['Anotador_Cronometrista','Anotador e cronometrista']]
  const partida = p => confronto(p) + ' · ' + fmtDataHora(p.data_hora)

  function cadastro(chave, singular, linhas, colunas, campos, descricao) {
    const alvo = '#tb-' + chave
    tabela(alvo,colunas,linhas)
    const abrir = linha => formulario((linha ? 'Editar ' : 'Cadastrar ') + singular, campos, linha, dados => gravar(chave,linha,dados))
    $('#' + chave + '-novo').onclick = () => abrir(null)
    ligarBotoes(alvo,[
      ['#' + chave + '-editar', abrir],
      ['#' + chave + '-excluir', linha => excluir(descricao(linha),chave,linha)]
    ])
  }

  cadastro('inscricoes','inscrição',INSCRICOES,[
    ['Torneio',i => torneio(i.idEdicao_torneio).nome_torneio],['Equipe',i => siglaDe(i.idTime)],
    ['Grupo',i => i.grupo],['Classificado',i => i.classificado ? 'Sim' : 'Não']
  ],[
    {nome:'idEdicao_torneio',rotulo:'Torneio',opcoes:EDICOES.map(e => [e.id,e.nome_torneio + ' ' + e.semestre_ano])},
    {nome:'idTime',rotulo:'Time',opcoes:TIMES.map(t => [t.id,t.nome])},
    {nome:'grupo',rotulo:'Grupo',atributos:'maxlength="10"'},
    {nome:'classificado',rotulo:'Classificado',opcoes:[[0,'Não'],[1,'Sim']]}
  ], i => 'a inscrição de ' + siglaDe(i.idTime))

  cadastro('escalas','escala',ESCALAS,[
    ['Partida',s => partida(jogo(s.idPartida))],['Árbitro',s => arbitro(s.idArbitro).nome],
    ['Função',s => funcoes.find(([valor]) => valor === s.funcao)[1]]
  ],[
    {nome:'idPartida',rotulo:'Partida',opcoes:PARTIDAS.map(p => [p.id,partida(p)])},
    {nome:'idArbitro',rotulo:'Árbitro',opcoes:ARBITROS.map(a => [a.id,a.nome])},
    {nome:'funcao',rotulo:'Função',opcoes:funcoes}
  ], s => 'a escala de ' + arbitro(s.idArbitro).nome)

  tabela('#tb-disciplina',[
    ['Partida',e => partida(jogo(e.idPartida))],['Atleta',e => atletaDe(e.idAtleta).nome],
    ['Motivo da expulsão',e => e.motivo_ocorrencia || '—'],['Jogos de suspensão',e => e.jogos_suspensao]
  ], EVENTOS.filter(e => e.tipo_evento === 'Cartao_Vermelho'))
  ligarBotoes('#tb-disciplina',[['#agravar', async e => {
    if (e.jogos_suspensao !== 1) return avisar('Selecione uma suspensão de um jogo.',true)
    if (!confirm('A comissão reconhece violência ou atitude antidesportiva e confirma a suspensão de dois jogos?')) return
    try { await gravar('sumula',e,{jogos_suspensao:2}) } catch (erro) { avisar(erro.message,true) }
  }]])
}

iniciar('comissao', dados => {
  const { TIMES, EDICOES, PARTIDAS, ARBITROS, INSCRICOES, siglaDe, elenco, confronto } = dados
  const DURACOES = [15, 20, 30, 40].map((d) => [d, `${d} minutos`])
  const CRONOMETROS = [['Continuo', 'Contínuo'], ['Paralisado', 'Com paralisação']]
  const GRUPOS = [['Grupo A', 'Grupo A'], ['Grupo B', 'Grupo B'], ['Unico', 'Grupo único']]
  const FASES = ['Grupos', 'Oitavas', 'Quartas', 'Semifinal', 'Final', 'Jogo_Extra'].map((f) => [f, f.replace('_', ' ')])
  const rotuloTorneio = (e) => `${e.nome_torneio} ${e.semestre_ano}`
  const opcoesTorneio = EDICOES.map((e) => [e.id, rotuloTorneio(e)])
  const opcoesTime = TIMES.map((t) => [t.id, `${t.sigla} – ${t.nome}`])
  const cpfFormatado = (cpf) => cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')

  const camposTorneio = [
    { nome: 'nome_torneio', rotulo: 'Nome do torneio', atributos: 'maxlength="100"' },
    { nome: 'semestre_ano', rotulo: 'Semestre/ano (ex.: 2026/2)', atributos: 'maxlength="10"' },
    { nome: 'data_inicio', rotulo: 'Data de início', tipo: 'date' },
    { nome: 'data_fim', rotulo: 'Data de fim', tipo: 'date' },
    { nome: 'duracao_partida', rotulo: 'Duração da partida', opcoes: DURACOES },
    { nome: 'tipo_cronometro', rotulo: 'Cronômetro', opcoes: CRONOMETROS }
  ]
  const validarTorneio = (d) => (d.data_fim < d.data_inicio ? 'A data de fim não pode ser anterior à data de início.' : '')

  const camposTime = [
    { nome: 'nome', rotulo: 'Nome do time', atributos: 'maxlength="100"' },
    { nome: 'sigla', rotulo: 'Sigla (até 3 letras)', atributos: 'maxlength="3" class="campo-sigla"' },
    { nome: 'curso', rotulo: 'Curso', atributos: 'maxlength="100"' }
  ]
  const camposInscricao = [
    { nome: 'idEdicao_torneio', rotulo: 'Torneio', opcoes: opcoesTorneio },
    { nome: 'grupo', rotulo: 'Grupo', opcoes: GRUPOS }
  ]

  const camposPartida = [
    { nome: 'idEdicao_torneio', rotulo: 'Torneio', opcoes: opcoesTorneio },
    { nome: 'fase', rotulo: 'Fase', opcoes: FASES },
    { nome: 'idTime1', rotulo: 'Time 1', opcoes: opcoesTime },
    { nome: 'idTime2', rotulo: 'Time 2', opcoes: opcoesTime },
    { nome: 'data_hora', rotulo: 'Data e hora', tipo: 'datetime-local' },
    { nome: 'quadra', rotulo: 'Quadra', atributos: 'maxlength="100"' }
  ]
  const validarPartida = (d) => (d.idTime1 === d.idTime2 ? 'Um time não pode jogar contra si mesmo.' : '')
  const prepararPartida = prepararTimesDaPartida(INSCRICOES)

  const camposArbitro = [
    { nome: 'nome', rotulo: 'Nome do árbitro', atributos: 'maxlength="100"' },
    { nome: 'cpf', rotulo: 'CPF (11 números)', atributos: 'maxlength="11" pattern="[0-9]{11}" inputmode="numeric"' },
    { nome: 'telefone', rotulo: 'Telefone', atributos: 'maxlength="20"' }
  ]

  // ---------- torneios ----------
  tabela('#tb-torneios', [
    ['Torneio', (e) => e.nome_torneio],
    ['Semestre', (e) => e.semestre_ano],
    ['Início', (e) => fmtData(e.data_inicio)],
    ['Fim', (e) => fmtData(e.data_fim)],
    ['Duração', (e) => `${e.duracao_partida} min`],
    ['Cronômetro', (e) => (e.tipo_cronometro === 'Continuo' ? 'Contínuo' : 'Com paralisação')]
  ], EDICOES)
  ligarBotoes('#tb-torneios', [
    ['#editar-torneio', (e) => formulario('Editar torneio', camposTorneio, e, d => gravar('torneios',e,d), validarTorneio)],
    ['#excluir-torneio', (e) => excluir(`o torneio ${rotuloTorneio(e)}`,'torneios',e)]
  ])
  $('#novo-torneio').addEventListener('click', () => formulario('Cadastrar torneio', camposTorneio, {}, d => gravar('torneios',null,d), validarTorneio))

  // ---------- times ----------
  tabela('#tb-times', [
    ['Sigla', (t) => t.sigla],
    ['Nome', (t) => t.nome],
    ['Curso', (t) => t.curso],
    ['Atletas', (t) => `${elenco(t.id).length}/15`, 'num']
  ], TIMES)
  ligarBotoes('#tb-times', [
    ['#inscrever-time', (t) => formulario(`Inscrever ${t.sigla} em um torneio`, camposInscricao, {}, d => gravar('inscricoes',null,{...d,idTime:t.id,classificado:0}))],
    ['#editar-time', (t) => formulario('Editar time', camposTime, t, d => gravar('times',t,d))],
    ['#excluir-time', (t) => excluir(`o time ${t.nome}`,'times',t)]
  ])
  $('#novo-time').addEventListener('click', () => formulario('Cadastrar time', camposTime, {}, d => gravar('times',null,d)))

  // ---------- partidas ----------
  tabela('#tb-partidas', [
    ['Data e hora', (p) => fmtDataHora(p.data_hora)],
    ['Torneio', (p) => rotuloTorneio(EDICOES.find((e) => e.id === p.idEdicao_torneio))],
    ['Fase', (p) => p.fase.replace('_', ' ')],
    ['Confronto', confronto, 'confronto'],
    ['Quadra', (p) => p.quadra]
  ], PARTIDAS)
  ligarBotoes('#tb-partidas', [
    ['#editar-partida', (p) => formulario('Editar partida', camposPartida, p, d => gravar('partidas',p,d), validarPartida, prepararPartida)],
    ['#excluir-partida', (p) => excluir(`a partida ${confronto(p)}`,'partidas',p)]
  ])
  $('#nova-partida').addEventListener('click', () => formulario('Cadastrar partida', camposPartida, {}, d => gravar('partidas',null,d), validarPartida, prepararPartida))

  // ---------- árbitros ----------
  tabela('#tb-arbitros', [
    ['Nome', (a) => a.nome],
    ['CPF', (a) => cpfFormatado(a.cpf)],
    ['Telefone', (a) => a.telefone]
  ], ARBITROS)
  ligarBotoes('#tb-arbitros', [
    ['#editar-arbitro', (a) => formulario('Editar árbitro', camposArbitro, a, d => gravar('arbitros',a,d))],
    ['#excluir-arbitro', (a) => excluir(`o árbitro ${a.nome}`,'arbitros',a)]
  ])
  $('#novo-arbitro').addEventListener('click', () => formulario('Cadastrar árbitro', camposArbitro, {}, d => gravar('arbitros',null,d)))

  montarComissao(dados)
  abas()
})
