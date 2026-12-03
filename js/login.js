document.getElementById('form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault()
  const { email, senha } = Object.fromEntries(new FormData(evento.target))
  const botao = evento.target.querySelector('[type=submit]')
  botao.disabled = true
  try {
    const resposta = await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,senha})})
    const dados = await resposta.json()
    if (!resposta.ok) throw new Error(dados.erro)
    location.replace(dados.pagina)
  } catch (erro) {
    document.getElementById('erro-login').textContent = erro.message
  } finally { botao.disabled = false }
})
