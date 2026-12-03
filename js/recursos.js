const falhasDeCarregamento = []

document.addEventListener('error', evento => {
  const recurso = evento.target
  if (!recurso.matches?.('script[src], link[rel="stylesheet"]')) return
  const url = new URL(recurso.src || recurso.href)
  if (url.origin === location.origin) falhasDeCarregamento.push(url.pathname)
}, true)

document.addEventListener('load', evento => {
  if (evento.target.matches?.('link[data-fonte]')) evento.target.media = 'all'
}, true)

window.addEventListener('load', () => {
  if (!falhasDeCarregamento.length) return
  const aviso = document.createElement('p')
  aviso.className = 'falha-recurso'
  aviso.setAttribute('role','alert')
  aviso.textContent = 'Falha ao carregar: ' + falhasDeCarregamento.join(', ') + '.'
  document.body.prepend(aviso)
})
