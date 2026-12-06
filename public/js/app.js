const $ = (seletor) => document.querySelector(seletor)
const MAX_ATLETAS = 15
const POSICOES = { Goleiro: 'Goleiro', Fixo: 'Fixo', Ala: 'Ala', Pivo: 'Pivô' }
const estado = { times: [], atual: null, elenco: [] }

const esc = (valor) => String(valor).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
))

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
    headers: corpo ? { 'Content-Type': 'application/json' } : {},
    body: corpo ? JSON.stringify(corpo) : undefined
  })
  const dados = await resposta.json().catch(() => ({}))
  if (!resposta.ok) throw new Error(dados.erro || 'Não foi possível concluir a operação.')
  return dados
}

async function carregarTimes() {
  estado.times = await api('/api/times')
  renderizarTimes()
}

async function carregarElenco() {
  const idTime = estado.atual
  estado.elenco = []
  $('#elenco').hidden = true
  $('#sem-selecao').hidden = Boolean(estado.atual)
  if (!idTime) return
  const { time, atletas } = await api(`/api/times/${idTime}/atletas`)
  if (estado.atual !== idTime) return
  estado.elenco = atletas
  renderizarElenco(time, atletas)
  $('#elenco').hidden = false
}

async function atualizar() {
  try {
    await carregarTimes()
    if (!estado.times.some(t => t.idTime === estado.atual)) estado.atual = null
    await carregarElenco()
  } catch {
    avisar('A operação foi salva. Recarregue a página para atualizar a lista.', true)
  }
}

function renderizarTimes() {
  const busca = $('#busca').value.trim().toLowerCase()
  const lista = estado.times.filter((t) => `${t.nome} ${t.sigla} ${t.curso}`.toLowerCase().includes(busca))
  $('#total').textContent = `${lista.length} de ${estado.times.length}`
  $('#lista-times').innerHTML = lista.map((t) => `
    <li><button type="button" class="item${t.idTime === estado.atual ? ' ativo' : ''}" data-id="${t.idTime}">
      <span class="sigla">${esc(t.sigla)}</span>
      <span><strong>${esc(t.nome)}</strong><small>${esc(t.curso)}</small></span>
      <span class="vagas">${t.atletas}/${MAX_ATLETAS}</span>
    </button></li>`).join('') || '<li class="vazio">Nenhum time encontrado.</li>'
}

function renderizarElenco(time, atletas) {
  const cheio = atletas.length >= MAX_ATLETAS
  $('#sigla-time').textContent = time.sigla
  $('#nome-time').textContent = time.nome
  $('#curso-time').textContent = time.curso
  $('#vagas-texto').textContent = cheio
    ? `Elenco completo: ${atletas.length}/${MAX_ATLETAS} atletas`
    : `${atletas.length}/${MAX_ATLETAS} vagas ocupadas`
  $('#medidor').className = `medidor${cheio ? ' cheio' : ''}`
  $('#medidor').innerHTML = Array.from({ length: MAX_ATLETAS }, (_, i) => `<i class="${i < atletas.length ? 'cheia' : ''}"></i>`).join('')
  $('#novo-atleta').disabled = cheio
  $('#novo-atleta').title = cheio ? 'O time já tem 15 atletas.' : ''
  $('#corpo-elenco').innerHTML = atletas.map((a) => `
    <tr>
      <td class="camisa">${a.numero_camisa}</td>
      <td>${esc(a.nome)}</td>
      <td>${esc(a.matricula)}</td>
      <td>${POSICOES[a.posicao]}</td>
      <td class="acoes-linha">
        <button type="button" data-editar="${a.idAtleta}">Editar</button>
        <button type="button" class="perigo" data-excluir="${a.idAtleta}">Excluir</button>
      </td>
    </tr>`).join('') || '<tr><td colspan="5" class="vazio">Nenhum atleta inscrito. Use “Inscrever atleta” para começar.</td></tr>'
}

function abrirFormulario(dialogo, titulo, valores = {}) {
  const form = dialogo.querySelector('form')
  form.reset()
  form.elements.namedItem('id').value = ''
  form.querySelector('.erro').textContent = ''
  form.querySelector('h2').textContent = titulo
  for (const [campo, valor] of Object.entries(valores)) {
    if (valor != null && form.elements[campo]) form.elements[campo].value = valor
  }
  dialogo.showModal()
}

function aoEnviar(form, acao) {
  form.addEventListener('submit', async (evento) => {
    evento.preventDefault()
    const botao = form.querySelector('[type=submit]')
    botao.disabled = true
    try {
      await acao(Object.fromEntries(new FormData(form)))
      form.closest('dialog').close()
    } catch (erro) {
      form.querySelector('.erro').textContent = erro.message
    } finally {
      botao.disabled = false
    }
  })
}

function abrirAtleta(atleta = {}) {
  $('#form-atleta').elements.idTime.innerHTML = estado.times
    .map((t) => `<option value="${t.idTime}">${esc(t.sigla)} – ${esc(t.nome)}</option>`).join('')
  abrirFormulario($('#dlg-atleta'), atleta.idAtleta ? 'Editar atleta' : 'Inscrever atleta', {
    id: atleta.idAtleta,
    idTime: atleta.idTime ?? estado.atual,
    nome: atleta.nome,
    matricula: atleta.matricula,
    numero_camisa: atleta.numero_camisa,
    posicao: atleta.posicao
  })
}

aoEnviar($('#form-time'), async ({ id, ...dados }) => {
  if (id) {
    await api(`/api/times/${id}`, 'PUT', dados)
  } else {
    estado.atual = (await api('/api/times', 'POST', dados)).idTime
  }
  avisar(id ? 'Time atualizado.' : 'Time cadastrado.')
  await atualizar()
})

aoEnviar($('#form-atleta'), async ({ id, ...dados }) => {
  await api(id ? `/api/atletas/${id}` : '/api/atletas', id ? 'PUT' : 'POST', dados)
  estado.atual = Number(dados.idTime)
  avisar(id ? 'Atleta atualizado.' : 'Atleta inscrito.')
  await atualizar()
})

async function excluir(url, descricao, aposExcluir) {
  if (!confirm(`Excluir ${descricao}? Esta ação não pode ser desfeita.`)) return
  try {
    const { mensagem } = await api(url, 'DELETE')
    aposExcluir?.()
    avisar(mensagem)
    await atualizar()
  } catch (erro) {
    avisar(erro.message, true)
  }
}

const timeAtual = () => estado.times.find((t) => t.idTime === estado.atual)

$('#busca').addEventListener('input', renderizarTimes)
$('#novo-time').addEventListener('click', () => abrirFormulario($('#dlg-time'), 'Cadastrar time'))
$('#novo-atleta').addEventListener('click', () => abrirAtleta())

$('#lista-times').addEventListener('click', async (evento) => {
  const botao = evento.target.closest('[data-id]')
  if (!botao) return
  estado.atual = Number(botao.dataset.id)
  renderizarTimes()
  try { await carregarElenco() } catch (erro) { avisar(erro.message, true) }
})

$('#editar-time').addEventListener('click', () => {
  const t = timeAtual()
  abrirFormulario($('#dlg-time'), 'Editar time', { id: t.idTime, nome: t.nome, sigla: t.sigla, curso: t.curso })
})

$('#excluir-time').addEventListener('click', () => {
  const t = timeAtual()
  excluir(`/api/times/${t.idTime}`, `o time ${t.nome}`, () => { estado.atual = null })
})

$('#corpo-elenco').addEventListener('click', (evento) => {
  const botao = evento.target.closest('button')
  if (!botao) return
  const id = Number(botao.dataset.editar ?? botao.dataset.excluir)
  const atleta = estado.elenco.find((a) => a.idAtleta === id)
  if (botao.dataset.editar) abrirAtleta(atleta)
  else excluir(`/api/atletas/${id}`, `o atleta ${atleta.nome}`)
})

document.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()))

carregarTimes().catch((erro) => avisar(erro.message, true))
