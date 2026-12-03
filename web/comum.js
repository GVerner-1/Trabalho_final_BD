// Funções compartilhadas pelas telas de perfil (visitante, mesário e comissão).
const $ = (seletor, raiz = document) => raiz.querySelector(seletor)

const esc = (valor) => String(valor).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
))
const chip = (texto, tipo = '') => ({ html: `<span class="chip ${tipo}">${esc(texto)}</span>` })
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

// Enquanto não há back end, salvar e excluir só mostram este aviso.
// Na integração, troque `previa` por a chamada à API de cada tela.
const previa = () => avisar('Prévia da tela: nada foi gravado.')
const excluir = (descricao) => {
  if (confirm(`Excluir ${descricao}? Esta ação não pode ser desfeita.`)) previa()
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
function formulario(titulo, campos, valores, aoSalvar, validar) {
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
  $('[data-fechar]', form).onclick = () => dialogo.close()
  form.onsubmit = (evento) => {
    evento.preventDefault()
    const dados = Object.fromEntries(new FormData(form))
    const problema = validar?.(dados)
    if (problema) {
      $('.erro', form).textContent = problema
      return
    }
    aoSalvar(dados)
    dialogo.close()
  }
  dialogo.showModal()
}

// Botões [data-aba="x"] mostram a seção <section id="aba-x" class="aba">.
function abas() {
  const botoes = [...document.querySelectorAll('[data-aba]')]
  const mostrar = (id) => {
    botoes.forEach((b) => b.setAttribute('aria-selected', b.dataset.aba === id))
    document.querySelectorAll('.aba').forEach((s) => { s.hidden = s.id !== `aba-${id}` })
  }
  botoes.forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.aba)))
  mostrar(botoes[0].dataset.aba)
}
