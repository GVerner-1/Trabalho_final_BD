iniciar('visitante', (dados) => {
  const { TIMES, EDICOES = [], CLASSIFICACAO = {}, timeDe, elenco, nomePosicao } = dados
  const MAX_ATLETAS = 15
  const torneioElencos = $('#torneio-elencos')
  let atual = null

  // ---------- times e elencos ----------
  function timesDoTorneio() {
    const id = torneioElencos.value
    if (!id) return TIMES
    const inscritos = new Set((CLASSIFICACAO[id] ?? []).map((linha) => linha.idTime))
    return TIMES.filter((time) => inscritos.has(time.id))
  }

  function listar() {
    const busca = $('#busca').value.trim().toLowerCase()
    const times = timesDoTorneio()
    const lista = times.filter((t) => `${t.nome} ${t.sigla} ${t.curso}`.toLowerCase().includes(busca))
    $('#total').textContent = `${lista.length} de ${times.length}`
    $('#lista-times').innerHTML = lista.map((t) => `
      <li><button type="button" class="item${t.id === atual ? ' ativo' : ''}" data-id="${t.id}">
        <span class="sigla">${esc(t.sigla)}</span>
        <span><strong>${esc(t.nome)}</strong><small>${esc(t.curso)}</small></span>
        <span class="vagas">${elenco(t.id).length}/${MAX_ATLETAS}</span>
      </button></li>`).join('') || '<li class="vazio">Nenhum time encontrado.</li>'
  }

  function mostrarElenco() {
    $('#sem-selecao').hidden = atual !== null
    $('#elenco').hidden = atual === null
    if (atual === null) return
    const time = timeDe(atual)
    const atletas = elenco(atual)
    const cheio = atletas.length >= MAX_ATLETAS
    $('#sigla-time').textContent = time.sigla
    $('#nome-time').textContent = time.nome
    $('#curso-time').textContent = time.curso
    $('#vagas-texto').textContent = cheio
      ? `Elenco completo: ${atletas.length}/${MAX_ATLETAS} atletas`
      : `${atletas.length}/${MAX_ATLETAS} vagas ocupadas`
    $('#medidor').className = `medidor${cheio ? ' cheio' : ''}`
    $('#medidor').innerHTML = Array.from({ length: MAX_ATLETAS }, (_, i) => `<i class="${i < atletas.length ? 'cheia' : ''}"></i>`).join('')
    tabela('#tb-elenco', [
      ['Camisa', (a) => a.numero_camisa, 'camisa'],
      ['Nome', (a) => a.nome],
      ['Posição', (a) => nomePosicao(a.posicao)]
    ], atletas.filter(a => a.nome.toLowerCase().includes($('#busca-jogador').value.trim().toLowerCase())), { leitura: true })
  }

  $('#busca-jogador').addEventListener('input', mostrarElenco)
  $('#busca').addEventListener('input', listar)
  torneioElencos.innerHTML += EDICOES.map((e) => `<option value="${e.id}">${esc(`${e.nome_torneio} ${e.semestre_ano}`)}</option>`).join('')
  torneioElencos.disabled = !EDICOES.length
  torneioElencos.addEventListener('change', () => {
    if (!timesDoTorneio().some((time) => time.id === atual)) {
      atual = null
      $('#busca-jogador').value = ''
    }
    listar()
    mostrarElenco()
  })
  $('#lista-times').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-id]')
    if (!botao) return
    $('#busca-jogador').value = ''
    atual = Number(botao.dataset.id)
    listar()
    mostrarElenco()
  })

  listar()
  abas()
  const categorias = [...document.querySelectorAll('.alternar-relatorios button')]
  for (const botao of categorias) {
    botao.addEventListener('click', () => {
      for (const categoria of categorias) {
        const ativa = categoria === botao
        categoria.setAttribute('aria-pressed', String(ativa))
        document.getElementById(categoria.getAttribute('aria-controls')).hidden = !ativa
      }
    })
  }
  if (dados.EDICOES) mostrarRelatorios(dados)
  else {
    $('#sel-torneio').disabled = true
    $('#torneio-info').textContent = 'Classificação e artilharia indisponíveis no momento.'
  }
})
