iniciar('mesario', ({ TIMES, EDICOES, ESCALAS, ARBITROS, PARTIDAS, EVENTOS, siglaDe, elenco, atletaDe, confronto }) => {
  const FASES = ['Grupos', 'Oitavas', 'Quartas', 'Semifinal', 'Final', 'Jogo_Extra'].map((f) => [f, f.replace('_', ' ')])
  const TIPOS = {
    Gol: ['Gol', 'gol'], Cartao_Amarelo: ['Cartão amarelo', 'amarelo'],
    Cartao_Vermelho: ['Cartão vermelho', 'vermelho'], Falta: ['Falta', '']
  }
  const PERIODOS = ['1° Tempo', '2° Tempo', 'Prorrogação', 'Pênaltis'].map((p) => [p, p])
  const SUSPENSOES = [[0, 'Nenhum jogo'], [1, '1 jogo']]
  const SITUACOES = [['Nao_aplicavel', 'Não se aplica'], ['Pendente', 'Pendente'], ['Cumprida', 'Cumprida']]

  const rotuloFase = (p) => p.fase.replace('_', ' ')

  // ---------- partidas ----------
  function validarPartida(d) {
    const [a, b] = [d.penaltis_time1, d.penaltis_time2]
    if ((a === '') !== (b === '')) return 'Informe os pênaltis dos dois times ou deixe os dois em branco.'
    if (a !== '' && a === b) return 'A disputa de pênaltis não pode terminar empatada.'
    return ''
  }

  function editarPartida(p) {
    const [t1, t2] = [siglaDe(p.idTime1), siglaDe(p.idTime2)]
    const numero = { tipo: 'number', atributos: 'min="0"' }
    formulario(`Atualizar placar ${t1} × ${t2}`, [
      { nome: 'gols_time1', rotulo: `Gols de ${t1}`, ...numero },
      { nome: 'gols_time2', rotulo: `Gols de ${t2}`, ...numero },
      { nome: 'penaltis_time1', rotulo: `Pênaltis de ${t1}`, ...numero, obrigatorio: false },
      { nome: 'penaltis_time2', rotulo: `Pênaltis de ${t2}`, ...numero, obrigatorio: false }
    ], p, d => gravar('partidas',p,d), validarPartida)
  }

  function renderPartidas() {
    const fase = $('#filtro-fase').value
    tabela('#tb-partidas', [
      ['Data e hora', (p) => fmtDataHora(p.data_hora)],
      ['Fase', rotuloFase],
      ['Confronto', confronto, 'confronto'],
      ['Quadra', (p) => p.quadra]
    ], PARTIDAS.filter((p) => !fase || p.fase === fase))
  }

  $('#filtro-fase').innerHTML = '<option value="">Todas as fases</option>'
    + FASES.filter(([fase]) => PARTIDAS.some((p) => p.fase === fase)).map(([v, r]) => `<option value="${v}">${r}</option>`).join('')
  $('#filtro-fase').addEventListener('change', renderPartidas)
  ligarBotoes('#tb-partidas', [['#editar-partida', editarPartida]])
  renderPartidas()

  // ---------- súmula ----------
  const partidaAtual = () => PARTIDAS.find((p) => p.id === Number($('#sel-partida').value))

  function validarEvento(d) {
    if (d.jogos_suspensao !== '0' && d.status_suspensao === 'Nao_aplicavel') return 'Informe se a suspensão está pendente ou cumprida.'
    if (d.jogos_suspensao === '0' && d.status_suspensao !== 'Nao_aplicavel') return 'Sem jogos de suspensão, a situação deve ser “Não se aplica”.'
    return ''
  }

  function formularioEvento(titulo, valores) {
    const p = partidaAtual()
    const atletas = [...elenco(p.idTime1), ...elenco(p.idTime2)]
    const anterior = atletaDe(valores.idAtleta)
    if (anterior && !atletas.some(a => a.idAtleta === anterior.idAtleta)) atletas.push(anterior)
    formulario(titulo, [
      { nome: 'tipo_evento', rotulo: 'Evento', opcoes: Object.entries(TIPOS).map(([v, t]) => [v, t[0]]) },
      { nome: 'periodo', rotulo: 'Período', opcoes: PERIODOS },
      { nome: 'minuto_jogo', rotulo: 'Minuto do jogo', tipo: 'number', atributos: 'min="0"' },
      { nome: 'idAtleta', rotulo: 'Atleta', opcoes: atletas.map((a) => [a.idAtleta, `${siglaDe(a.idTime)} ${a.numero_camisa} – ${a.nome}`]) },
      { nome: 'motivo_ocorrencia', rotulo: 'Motivo da ocorrência', atributos: 'maxlength="150"', obrigatorio: false },
      { nome: 'jogos_suspensao', rotulo: 'Jogos de suspensão', opcoes: valores.jogos_suspensao === 2 ? [[2,'2 jogos (decisão da comissão)']] : SUSPENSOES },
      { nome: 'status_suspensao', rotulo: 'Situação da suspensão', opcoes: SITUACOES }
    ], valores, d => gravar('sumula',valores.id ? valores : null,{...d,idPartida:p.id}), validarEvento)
  }

  function renderSumula() {
    const p = partidaAtual()
    $('#novo-evento').disabled = !p || ![...elenco(p.idTime1),...elenco(p.idTime2)].length
    if (!p) { $('#placar').textContent = 'Nenhuma partida cadastrada.'; tabela('#tb-eventos',[['Evento', e => e.tipo_evento]],[]); return }
    $('#placar').innerHTML = `<span class="sigla-grande">${esc(rotuloFase(p))}</span>
      <h2>${esc(confronto(p))}</h2><p>${esc(p.quadra)}, ${esc(fmtDataHora(p.data_hora))}</p>`
    const eventos = EVENTOS.filter((e) => e.idPartida === p.id)
      .sort((a, b) => PERIODOS.findIndex(([p]) => p === a.periodo) - PERIODOS.findIndex(([p]) => p === b.periodo) || a.minuto_jogo - b.minuto_jogo)
    tabela('#tb-eventos', [
      ['Período', (e) => e.periodo],
      ['Minuto', (e) => `${e.minuto_jogo}'`, 'num'],
      ['Evento', (e) => chip(...TIPOS[e.tipo_evento])],
      ['Atleta', (e) => { const a = atletaDe(e.idAtleta); return `${siglaDe(a.idTime)} ${a.numero_camisa} – ${a.nome}` }],
      ['Motivo', (e) => e.motivo_ocorrencia || '—'],
      ['Suspensão', (e) => (e.jogos_suspensao ? `${e.jogos_suspensao} ${e.jogos_suspensao === 1 ? 'jogo' : 'jogos'}, ${e.status_suspensao.toLowerCase()}` : '—')]
    ], eventos)
  }

  $('#sel-partida').innerHTML = PARTIDAS.map((p) => `<option value="${p.id}">${esc(`${siglaDe(p.idTime1)} × ${siglaDe(p.idTime2)}, ${rotuloFase(p)}, ${fmtDataHora(p.data_hora)}`)}</option>`).join('')
  const selecionada = new URL(location.href).searchParams.get('partida')
  if (PARTIDAS.some(p => String(p.id) === selecionada)) $('#sel-partida').value = selecionada
  $('#sel-partida').addEventListener('change', () => {
    const url = new URL(location.href)
    url.searchParams.set('partida',$('#sel-partida').value)
    history.replaceState(null,'',url)
    renderSumula()
  })
  $('#novo-evento').addEventListener('click', () => formularioEvento('Registrar evento', {}))
  ligarBotoes('#tb-eventos', [
    ['#editar-evento', (e) => formularioEvento('Editar evento', e)],
    ['#excluir-evento', (e) => excluir(`o evento do minuto ${e.minuto_jogo}`,'sumula',e)]
  ])
  renderSumula()
  tabela('#tb-torneios',[['Torneio',e => e.nome_torneio],['Semestre',e => e.semestre_ano],['Início',e => fmtData(e.data_inicio)],['Fim',e => fmtData(e.data_fim)]],EDICOES,{leitura:true})
  $('#consulta-time').innerHTML = TIMES.map(t => `<option value="${t.id}">${esc(t.nome)}</option>`).join('')
  const mostrarAtletas = () => tabela('#tb-atletas',[['Atleta',a => a.nome],['Camisa',a => a.numero_camisa],['Posição',a => a.posicao]],elenco(Number($('#consulta-time').value)),{leitura:true})
  $('#consulta-time').onchange = mostrarAtletas
  mostrarAtletas()
  tabela('#tb-escalas',[
    ['Partida',s => { const p = PARTIDAS.find(p => p.id === s.idPartida); return confronto(p) + ' · ' + fmtDataHora(p.data_hora) }],
    ['Árbitro',s => ARBITROS.find(a => a.id === s.idArbitro).nome],['Função',s => s.funcao.replaceAll('_',' ')]
  ],ESCALAS,{leitura:true})
  abas()
})
