iniciar('visitante', ({ TIMES, timeDe, elenco, nomePosicao }) => {
  const MAX_ATLETAS = 15
  let atual = null

  // ---------- times e elencos ----------
  function listar() {
    const busca = $('#busca').value.trim().toLowerCase()
    const lista = TIMES.filter((t) => `${t.nome} ${t.sigla} ${t.curso}`.toLowerCase().includes(busca))
    $('#total').textContent = `${lista.length} de ${TIMES.length}`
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
  $('#lista-times').addEventListener('click', (evento) => {
    const botao = evento.target.closest('[data-id]')
    if (!botao) return
    $('#busca-jogador').value = ''
    atual = Number(botao.dataset.id)
    listar()
    mostrarElenco()
  })

  listar()
})
