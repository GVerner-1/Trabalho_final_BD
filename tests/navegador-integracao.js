import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as esperar } from 'node:timers/promises'

export function localizarNavegador() {
  const pastas = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)
  const candidatos = pastas.flatMap((pasta) => [
    join(pasta, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    join(pasta, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    join(pasta, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe')
  ])
  if (process.env.TEST_BROWSER) candidatos.unshift(process.env.TEST_BROWSER)
  return candidatos.find((arquivo) => existsSync(arquivo))
}

async function aguardar(condicao, mensagem) {
  for (let i = 0; i < 100; i++) {
    const resultado = await condicao().catch(() => undefined)
    if (resultado) return resultado
    await esperar(100)
  }
  throw new Error(mensagem)
}

export async function verificarElencoNoNavegador(executavel, { url, email, senha, idTime, atleta }) {
  const pasta = resolve(tmpdir())
  const perfil = await mkdtemp(join(pasta, 'copa-ufes-browser-'))
  let navegador, socket, id = 0

  function enviar(method, params = {}) {
    const comando = ++id
    return new Promise((resolve, reject) => {
      const limite = setTimeout(() => {
        socket.removeEventListener('message', receber)
        reject(new Error(`Tempo esgotado no navegador: ${method}`))
      }, 5000)
      function receber(evento) {
        const resposta = JSON.parse(evento.data)
        if (resposta.id !== comando) return
        clearTimeout(limite)
        socket.removeEventListener('message', receber)
        if (resposta.error) reject(new Error(resposta.error.message))
        else resolve(resposta.result)
      }
      socket.addEventListener('message', receber)
      socket.send(JSON.stringify({ id: comando, method, params }))
    })
  }

  async function avaliar(expression) {
    const r = await enviar('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error('Falha ao executar uma ação no navegador.')
    return r.result.value
  }

  try {
    navegador = spawn(executavel, [
      '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${perfil}`,
      '--no-first-run', '--disable-background-networking', '--disable-component-update', 'about:blank'
    ], { stdio: 'ignore', windowsHide: true })
    await once(navegador, 'spawn')
    const porta = await aguardar(async () => {
      const texto = await readFile(join(perfil, 'DevToolsActivePort'), 'utf8')
      return /^\d+$/m.exec(texto)?.[0]
    }, 'O navegador não abriu o canal local de automação.')
    const abas = await (await fetch(`http://127.0.0.1:${Number(porta)}/json/list`)).json()
    socket = new WebSocket(abas.find((aba) => aba.type === 'page').webSocketDebuggerUrl)
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true })
      socket.addEventListener('error', () => reject(new Error('Falha na conexão com a aba do navegador.')), { once: true })
    })

    async function entrar() {
      await enviar('Page.navigate', { url: url + '/login.html' })
      await aguardar(() => avaliar('!!document.querySelector("#form-login") && document.readyState === "complete"'), 'Formulário de login indisponível.')
      await avaliar(`(() => {
        const form = document.querySelector('#form-login')
        form.elements.email.value = ${JSON.stringify(email)}
        form.elements.senha.value = ${JSON.stringify(senha)}
        form.requestSubmit()
      })()`)
      await aguardar(() => avaliar('location.pathname === "/administrador.html"'), 'O login pelo formulário não abriu o painel.')
    }

    async function conferirElenco() {
      const seletor = JSON.stringify(`#lista-times [data-id="${idTime}"]`)
      await aguardar(() => avaliar(`!!document.querySelector(${seletor})`), 'O time não apareceu no navegador.')
      await avaliar(`document.querySelector(${seletor}).click()`)
      await aguardar(() => avaliar(`document.querySelector('#corpo-elenco')?.textContent.includes(${JSON.stringify(atleta)})`), 'Atleta atualizado não apareceu no elenco.')
    }

    await entrar()
    await enviar('Page.navigate', { url: url + '/index.html' })
    await conferirElenco()
    await enviar('Page.reload', { ignoreCache: true })
    await aguardar(() => avaliar('performance.getEntriesByType("navigation")[0]?.type === "reload"'), 'A página não registrou o recarregamento.')
    await conferirElenco()
    assert.equal(await avaliar('fetch("/api/sair", {method:"POST"}).then(r => r.ok)'), true)
    await entrar()
    await enviar('Page.navigate', { url: url + '/index.html' })
    await conferirElenco()
  } finally {
    if (navegador?.pid && navegador.exitCode === null && navegador.signalCode === null) {
      const fim = once(navegador, 'exit')
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ id: ++id, method: 'Browser.close' }))
      else navegador.kill()
      if (await Promise.race([fim.then(() => false), esperar(2000, true)])) {
        navegador.kill()
        await fim
      }
    }
    socket?.close()
    assert.equal(dirname(resolve(perfil)), pasta)
    assert.ok(basename(perfil).startsWith('copa-ufes-browser-'))
    await rm(perfil, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  }
}
