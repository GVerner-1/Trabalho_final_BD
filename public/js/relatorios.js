function mostrarRelatorios({ EDICOES, PARTIDAS, CLASSIFICACAO, ARTILHARIA, timeDe, siglaDe, atletaDe, encerrada, confronto }) {
  const RODADAS = { Oitavas: 'Oitavas de final', Quartas: 'Quartas de final', Semifinal: 'Semifinal', Final: 'Final' }
  const colunasJogos = [
    ['Data e hora', (p) => fmtDataHora(p.data_hora)],
    ['Confronto', confronto, 'confronto'],
    ['Quadra', (p) => p.quadra]
  ]

  // ---------- partidas: chave da fase final ----------
  const vencedor = (p) => {
    if (!encerrada(p)) return null
    if (p.gols_time1 !== p.gols_time2) return p.gols_time1 > p.gols_time2 ? p.idTime1 : p.idTime2
    if (p.penaltis_time1 == null) return null
    return p.penaltis_time1 > p.penaltis_time2 ? p.idTime1 : p.idTime2
  }

  function cartaoJogo(p) {
    const fim = encerrada(p)
    const ganhou = vencedor(p)
    const time = (idTime, gols, penaltis) => `
      <div class="jogo-time${ganhou === idTime ? ' ganhou' : fim ? ' perdeu' : ''}">
        <span class="sigla">${esc(siglaDe(idTime))}</span>
        <span class="jogo-nome" title="${esc(timeDe(idTime).nome)}">${esc(timeDe(idTime).nome)}</span>
        <strong>${fim ? `${gols}${penaltis == null ? '' : ` (${penaltis})`}` : ''}</strong>
      </div>`
    const [situacao, tipo] = !fim ? ['A jogar', 'amarelo'] : [p.penaltis_time1 == null ? 'FIM' : 'FIM (P)', '']
    return `<article class="jogo">
      <div class="jogo-topo"><span>${esc(fmtDataHora(p.data_hora))}</span><span class="chip ${tipo}">${situacao}</span></div>
      ${time(p.idTime1, p.gols_time1, p.penaltis_time1)}${time(p.idTime2, p.gols_time2, p.penaltis_time2)}
    </article>`
  }

  function renderChave(rodadas) {
    const pares = (lista) => Array.from({ length: Math.ceil(lista.length / 2) }, (_, i) => lista.slice(i * 2, i * 2 + 2))
    $('#chave').innerHTML = rodadas.map(([fase, jogos], r) => {
      const celulas = jogos.map((p) => `<div class="celula">${cartaoJogo(p)}</div>`)
      const corpo = r === rodadas.length - 1
        ? celulas.join('')
        : pares(celulas).map((par) => `<div class="par">${par.join('')}</div>`).join('')
      return `<div class="rodada"><h4>${RODADAS[fase]}</h4><div class="rodada-corpo">${corpo}</div></div>`
    }).join('') || '<p class="suave">A fase final ainda não tem jogos definidos.</p>'
  }

  function renderTabelasJogos(seletor, secoes) {
    const destino = $(seletor)
    destino.replaceChildren()
    for (const [titulo, jogos] of secoes.length ? secoes : [['', []]]) {
      const tabelaJogos = document.createElement('table')
      destino.append(tabelaJogos)
      tabela(tabelaJogos, colunasJogos, jogos, { leitura: true })
      if (titulo) tabelaJogos.createCaption().textContent = titulo
    }
  }

  function renderJogosGrupos(partidas, classificacao) {
    const grupoPorTime = new Map(classificacao.map(({ idTime, grupo }) => [idTime, grupo]))
    const jogosPorGrupo = new Map([...grupoPorTime.values()].map((grupo) => [grupo, []]))
    const semGrupo = []
    for (const p of partidas) {
      if (p.fase !== 'Grupos') continue
      const grupo = grupoPorTime.get(p.idTime1)
      if (grupo && grupo === grupoPorTime.get(p.idTime2)) jogosPorGrupo.get(grupo).push(p)
      else semGrupo.push(p)
    }
    const secoes = [...jogosPorGrupo].filter(([, jogos]) => jogos.length)
    if (semGrupo.length) secoes.push(['Grupo não identificado', semGrupo])
    renderTabelasJogos('#jogos-grupos', secoes)
  }

  // ---------- partidas: classificação e artilharia ----------
  function renderClassificacao(idTorneio) {
    const linhas = CLASSIFICACAO[idTorneio] ?? []
    const grupos = [...new Set(linhas.map((l) => l.grupo))]
    const destino = $('#classificacao')
    destino.innerHTML = grupos.length ? '' : '<p class="painel vazio">Este torneio ainda não tem classificação.</p>'
    for (const grupo of grupos) {
      const doGrupo = linhas.filter((l) => l.grupo === grupo)
      const bloco = document.createElement('div')
      bloco.className = 'painel'
      bloco.innerHTML = `<div class="painel-topo"><h3>Classificação – ${esc(grupo)}</h3><span class="suave">Marca amarela: classificado para a 2ª fase</span></div><table></table>`
      destino.append(bloco)
      tabela($('table', bloco), [
        ['Pos', (l) => doGrupo.indexOf(l) + 1, 'num'],
        ['Time', (l) => `${siglaDe(l.idTime)} – ${timeDe(l.idTime).nome}`],
        ['Pts', (l) => l.pts, 'num'], ['J', (l) => l.j, 'num'], ['V', (l) => l.v, 'num'], ['E', (l) => l.e, 'num'],
        ['D', (l) => l.d, 'num'], ['GP', (l) => l.gp, 'num'], ['GC', (l) => l.gc, 'num'], ['SG', (l) => l.sg, 'num']
      ], doGrupo, { leitura: true, classe: (l) => (l.classificado ? 'destaque' : '') })
    }
  }

  function renderArtilharia(idTorneio) {
    const lista = (ARTILHARIA[idTorneio] ?? [])
      .map(([idAtleta, gols]) => ({ ...atletaDe(idAtleta), gols }))
      .sort((a, b) => b.gols - a.gols || a.nome.localeCompare(b.nome))
    tabela('#tb-artilharia', [
      ['Pos', (a) => lista.indexOf(a) + 1, 'num'],
      ['Atleta', (a) => a.nome],
      ['Camisa', (a) => a.numero_camisa, 'num'],
      ['Time', (a) => siglaDe(a.idTime)],
      ['Gols', (a) => a.gols, 'num']
    ], lista, { leitura: true })
  }

  function renderTorneio() {
    const id = Number($('#sel-torneio').value)
    const e = EDICOES.find((x) => x.id === id)
    const partidas = PARTIDAS.filter((p) => p.idEdicao_torneio === id)
    const rodadas = Object.keys(RODADAS)
      .map((fase) => [fase, partidas.filter((p) => p.fase === fase)])
      .filter(([, jogos]) => jogos.length)
    renderChave(rodadas)
    renderTabelasJogos('#jogos-mata-mata', rodadas.map(([fase, jogos]) => [RODADAS[fase], jogos]))
    renderClassificacao(id)
    renderArtilharia(id)
    renderJogosGrupos(partidas, CLASSIFICACAO[id] ?? [])
    if (!e) {
      $('#torneio-info').textContent = 'Nenhum torneio cadastrado.'
      return
    }
    $('#torneio-info').innerHTML = `<span class="sigla-grande">${esc(e.semestre_ano)}</span>
      <h2>${esc(e.nome_torneio)}</h2>
      <p>${fmtData(e.data_inicio)} a ${fmtData(e.data_fim)}, partidas de ${e.duracao_partida} minutos, cronômetro ${e.tipo_cronometro === 'Continuo' ? 'contínuo' : 'com paralisação'}</p>`
  }

  $('#sel-torneio').innerHTML = EDICOES.map((e) => `<option value="${e.id}">${esc(`${e.nome_torneio} ${e.semestre_ano}`)}</option>`).join('')
  $('#sel-torneio').addEventListener('change', renderTorneio)
  renderTorneio()
}
