// Funções compartilhadas pelas telas de perfil (visitante, mesário e comissão).
const $ = (seletor, raiz = document) => raiz.querySelector(seletor)

const esc = (valor) => String(valor).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
))
const chip = (texto, tipo = '') => ({ texto, html: `<span class="chip ${tipo}">${esc(texto)}</span>` })
const fmtData = (iso) => iso.split('-').reverse().join('/')
const fmtDataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

let temporizador
function avisar(mensagem, erro = false) {
  const aviso = $('#aviso')
  aviso.textContent = mensagem
  aviso.className = `aviso visivel${erro ? ' erro' : ''}`
  clearTimeout(temporizador)
  temporizador = setTimeout(() => aviso.classList.remove('visivel'), 4000)
}

async function api(url, metodo = 'GET', corpo) {
  const resposta = await fetch(url, {
    method: metodo,
    headers: corpo ? {'Content-Type':'application/json'} : {},
    body: corpo ? JSON.stringify(corpo) : undefined
  })
  const dados = await resposta.json()
  if (!resposta.ok) {
    if (resposta.status === 401) location.assign('login.html')
    throw new Error(dados.erro || 'Falha na comunicação com o servidor.')
  }
  return dados
}

function caminho(recurso, linha) {
  if (!linha) return '/api/' + recurso
  let ids
  if (recurso === 'inscricoes') ids = [linha.idEdicao_torneio, linha.idTime]
  else if (recurso === 'escalas') ids = [linha.idPartida, linha.idArbitro]
  else ids = [linha.id ?? linha.idAtleta]
  return '/api/' + recurso + '/' + ids.join('/')
}

function recarregarAposAlteracao() {
  document.dispatchEvent(new Event('alteracao-concluida'))
  location.reload()
}

async function gravar(recurso, linha, dados) {
  await api(caminho(recurso,linha), linha ? 'PUT' : 'POST', dados)
  recarregarAposAlteracao()
}

async function excluir(descricao, recurso, linha) {
  if (!confirm('Excluir ' + descricao + '?')) return
  try {
    await api(caminho(recurso,linha),'DELETE')
    recarregarAposAlteracao()
  } catch (erro) { avisar(erro.message,true) }
}

async function iniciar(pagina, montar) {
  const link = $('.topo-usuario a')
  link.onclick = async evento => {
    evento.preventDefault()
    try {
      await api('/api/sair','POST')
      location.replace('login.html')
    } catch (erro) { avisar(erro.message,true) }
  }
  try {
    const dados = await api('/api/painel/' + pagina)
    if (dados.email) link.parentNode.firstChild.textContent = dados.email + ' '
    const timeDe = id => dados.TIMES.find(t => t.id === id)
    const siglaDe = id => timeDe(id).sigla
    const elenco = id => dados.ATLETAS.filter(a => a.idTime === id)
    const atletaDe = id => dados.ATLETAS.find(a => a.idAtleta === id)
    const encerrada = p => Boolean(p.encerrada)
    const nomePosicao = posicao => posicao === 'Pivo' ? 'Pivô' : posicao
    const confronto = p => {
      const inicio = siglaDe(p.idTime1), fim = siglaDe(p.idTime2)
      if (!encerrada(p)) return inicio + ' × ' + fim
      const penaltis = p.penaltis_time1 == null ? '' : ' (pênaltis ' + p.penaltis_time1 + ' × ' + p.penaltis_time2 + ')'
      return inicio + ' ' + p.gols_time1 + ' × ' + p.gols_time2 + ' ' + fim + penaltis
    }
    montar({...dados,timeDe,siglaDe,elenco,atletaDe,encerrada,nomePosicao,confronto})
  } catch (erro) { avisar(erro.message,true) }
}

// colunas: [título, (linha) => texto ou chip(), classe opcional]
// A linha escolhida (clique ou Enter) fica em t.selecionada; use ligarBotoes() para agir sobre ela.
// opções.leitura: tabela só de consulta, sem seleção. opções.classe: (linha) => classe extra da linha.
function tabela(alvo, colunas, linhas, { classe, leitura = false } = {}) {
  const t = typeof alvo === 'string' ? $(alvo) : alvo
  const celula = (v) => (v && v.html !== undefined ? v.html : esc(v ?? ''))
  const marca = (i) => (leitura ? '' : ` data-i="${i}" tabindex="0" aria-selected="false"`)
  t.selecionada = null
  t.innerHTML = `${leitura ? '' : '<caption>Clique em uma linha para selecioná-la.</caption>'}
    <thead><tr>${colunas.map((c) => `<th class="${c[2] ?? ''}">${esc(c[0])}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map((l, i) => `<tr class="${leitura ? '' : 'selecionavel '}${classe?.(l) ?? ''}"${marca(i)}>
      ${colunas.map((c) => `<td class="${c[2] ?? ''}">${celula(c[1](l))}</td>`).join('')}
    </tr>`).join('') || `<tr><td class="vazio" colspan="${colunas.length}">Nenhum registro.</td></tr>`}</tbody>`
  t.aoMudarSelecao?.()
  if (leitura) return
  const escolher = (tr) => {
    const jaEscolhida = tr.getAttribute('aria-selected') === 'true'
    t.querySelectorAll('tr[aria-selected="true"]').forEach((x) => x.setAttribute('aria-selected', 'false'))
    tr.setAttribute('aria-selected', String(!jaEscolhida))
    t.selecionada = jaEscolhida ? null : linhas[tr.dataset.i]
    t.aoMudarSelecao?.()
  }
  t.onclick = (evento) => {
    const tr = evento.target.closest('tr[data-i]')
    if (tr) escolher(tr)
  }
  t.onkeydown = (evento) => {
    if ((evento.key === 'Enter' || evento.key === ' ') && evento.target.matches('tr[data-i]')) {
      evento.preventDefault()
      escolher(evento.target)
    }
  }
}

// Liga botões à linha selecionada: pares [seletor do botão, (linha) => ação].
// Os botões ficam desabilitados enquanto nenhuma linha estiver selecionada.
function ligarBotoes(alvo, pares) {
  const t = typeof alvo === 'string' ? $(alvo) : alvo
  const botoes = pares.map(([seletor, acao]) => {
    const botao = $(seletor)
    botao.onclick = () => t.selecionada && acao(t.selecionada)
    return botao
  })
  t.aoMudarSelecao = () => botoes.forEach((b) => {
    b.disabled = !t.selecionada
    b.title = t.selecionada ? '' : 'Selecione uma linha da tabela primeiro.'
  })
  t.aoMudarSelecao()
}

// campos: { nome, rotulo, tipo, opcoes: [[valor, rótulo]], atributos, obrigatorio }
// A tela precisa de <dialog id="dlg"><form></form></dialog>.
function formulario(titulo, campos, valores, aoSalvar, validar, preparar) {
  const dialogo = $('#dlg')
  const form = $('form', dialogo)
  const entrada = (c) => {
    const obrigatorio = c.obrigatorio === false ? '' : ' required'
    return c.opcoes
      ? `<select name="${c.nome}"${obrigatorio}>${c.opcoes.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join('')}</select>`
      : `<input name="${c.nome}" type="${c.tipo ?? 'text'}" ${c.atributos ?? ''}${obrigatorio}>`
  }
  form.className = campos.length > 4 ? 'grade' : ''
  form.innerHTML = `<h2>${esc(titulo)}</h2>
    ${campos.map((c) => `<label>${esc(c.rotulo)}${entrada(c)}</label>`).join('')}
    <p class="erro" role="alert"></p>
    <div class="acoes">
      <button type="button" data-fechar>Cancelar</button>
      <button type="submit" class="principal">Salvar</button>
    </div>`
  for (const c of campos) if (valores?.[c.nome] != null) form.elements[c.nome].value = valores[c.nome]
  preparar?.(form, valores)
  $('[data-fechar]', form).onclick = () => dialogo.close()
  form.onsubmit = async (evento) => {
    evento.preventDefault()
    const dados = Object.fromEntries(new FormData(form))
    const problema = validar?.(dados)
    if (problema) {
      $('.erro', form).textContent = problema
      return
    }
    const botao = form.querySelector('[type=submit]')
    botao.disabled = true
    try {
      await aoSalvar(dados)
      dialogo.close()
    } catch (erro) {
      $('.erro',form).textContent = erro.message
    } finally { botao.disabled = false }
  }
  dialogo.showModal()
}

function prepararTimesDaPartida(inscricoes) {
  return (form, valores) => {
    const edicao = form.elements.idEdicao_torneio
    const time1 = form.elements.idTime1
    const time2 = form.elements.idTime2
    const opcoes = [...time1.options].map(({ value, text }) => [value, text])
    time1.value = String(valores?.idTime1 ?? '')
    time2.value = String(valores?.idTime2 ?? '')

    function atualizar() {
      const inscritos = new Set(inscricoes.filter((i) => String(i.idEdicao_torneio) === edicao.value).map((i) => String(i.idTime)))
      const disponiveis = opcoes.filter(([id]) => inscritos.has(id))
      const selecao1 = inscritos.has(time1.value) ? time1.value : ''
      const selecao2 = inscritos.has(time2.value) && time2.value !== selecao1 ? time2.value : ''
      const mensagem = disponiveis.length ? 'Selecione um time' : 'Nenhum time inscrito'
      for (const [campo, selecionado, outro] of [[time1, selecao1, selecao2], [time2, selecao2, selecao1]]) {
        const opcoesCampo = disponiveis.filter(([id]) => id !== outro).map(([id, nome]) => new Option(nome, id))
        campo.replaceChildren(new Option(mensagem, ''), ...opcoesCampo)
        campo.value = selecionado
      }
    }

    for (const campo of [edicao, time1, time2]) campo.addEventListener('change', atualizar)
    atualizar()
  }
}

// Botões [data-aba="x"] mostram a seção <section id="aba-x" class="aba">.
function abas() {
  const botoes = [...document.querySelectorAll('[data-aba]')]
  const mostrar = (id) => {
    botoes.forEach((b) => b.setAttribute('aria-selected', b.dataset.aba === id))
    document.querySelectorAll('.aba').forEach((s) => { s.hidden = s.id !== `aba-${id}` })
  }
  botoes.forEach((b) => b.addEventListener('click', () => { history.replaceState(null,'','#' + b.dataset.aba); mostrar(b.dataset.aba) }))
  mostrar(botoes.find(b => '#' + b.dataset.aba === location.hash)?.dataset.aba || botoes[0].dataset.aba)
}
