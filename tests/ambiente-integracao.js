import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { setTimeout as esperar } from 'node:timers/promises'
import { parseEnv } from 'node:util'
import mysql from 'mysql2/promise'

export async function abrirAmbiente(t) {
  const env = parseEnv(readFileSync(new URL('../.env.test', import.meta.url), 'utf8'))
  const { DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD } = env
  assert.match(DB_NAME ?? '', /^futsal_db_teste(?:_[a-z0-9]+)?$/)
  assert.ok(['127.0.0.1', 'localhost', '::1'].includes(DB_HOST), 'Use somente MySQL local.')
  assert.ok(DB_USER && DB_PASSWORD, 'Configure a conta exclusiva em .env.test.')
  assert.ok(Number.isInteger(Number(DB_PORT)) && Number(DB_PORT) > 0 && Number(DB_PORT) <= 65535)
  const porta = Number(env.PORT ?? 3001)
  assert.ok(Number.isInteger(porta) && porta >= 1024 && porta <= 65535 && porta !== 3000)

  const config = {
    host: DB_HOST, port: Number(DB_PORT), database: DB_NAME, user: DB_USER, password: DB_PASSWORD,
    dateStrings: true, allowPublicKeyRetrieval: true
  }
  const db = await mysql.createConnection(config)
  t.after(() => db.end())
  async function confirmarEsquema(conexao = db) {
    const [[{ esquema }]] = await conexao.query('SELECT DATABASE() AS esquema')
    assert.equal(esquema, DB_NAME)
  }
  await confirmarEsquema()
  const [regras] = await db.query('SHOW GRANTS FOR CURRENT_USER()')
  const [[{ parcial }]] = await db.query('SELECT @@partial_revokes AS parcial')
  const nomeLiteral = parcial ? DB_NAME : DB_NAME.replaceAll('_', '\\_')
  const escopo = 'ON `' + nomeLiteral + '`.* TO '
  const concessoes = regras.map((r) => Object.values(r)[0])
  assert.equal(concessoes.length, 2, 'A conta deve ter apenas privilégios do esquema de testes.')
  assert.ok(concessoes.some((r) => r.startsWith('GRANT USAGE ON *.* TO ') && !r.includes('WITH GRANT OPTION')))
  const regraTeste = concessoes.find((r) => r.includes(escopo))
  assert.ok(regraTeste && !regraTeste.includes('WITH GRANT OPTION'))
  assert.deepEqual(regraTeste.slice('GRANT '.length).split(' ' + escopo)[0].split(', ').sort(), ['DELETE', 'INSERT', 'SELECT', 'UPDATE'])
  await assert.rejects(db.query('SELECT 1 FROM `futsal_db`.`time` LIMIT 1'), (e) => (
    ['ER_TABLEACCESS_DENIED_ERROR', 'ER_DBACCESS_DENIED_ERROR'].includes(e.code)
  ))

  const observador = await mysql.createConnection(config)
  t.after(() => observador.end())
  await confirmarEsquema(observador)

  let processo
  let esquemaConfirmadoNaApi = false
  const url = `http://127.0.0.1:${porta}`

  async function pararServidor() {
    esquemaConfirmadoNaApi = false
    if (!processo?.pid || processo.exitCode !== null || processo.signalCode !== null) return
    const encerrado = once(processo, 'exit')
    processo.kill()
    await encerrado
  }
  t.after(pararServidor)

  async function iniciarServidor() {
    const sonda = createServer()
    await new Promise((resolve, reject) => {
      sonda.once('error', reject)
      sonda.listen(porta, '127.0.0.1', resolve)
    })
    await new Promise((resolve, reject) => sonda.close((erro) => erro ? reject(erro) : resolve()))
    const ambiente = { ...process.env, DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD, PORT: String(porta) }
    delete ambiente.NODE_OPTIONS
    processo = spawn(process.execPath, ['js/servidor.js'], { env: ambiente, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    processo.stderr.resume()
    let saida = ''
    processo.stdout.on('data', (dados) => { saida += dados.toString() })
    await once(processo, 'spawn')
    for (let tentativa = 0; tentativa < 80; tentativa++) {
      if (saida.includes(`Sistema no ar em http://localhost:${porta}`)) return
      if (processo.exitCode !== null || processo.signalCode !== null) break
      await esperar(100)
    }
    throw new Error('A instância de testes não iniciou na porta configurada.')
  }

  async function requisitar(metodo, caminho, { cookie, dados } = {}) {
    if (['POST', 'PUT', 'DELETE'].includes(metodo) && !['/api/login', '/api/sair'].includes(caminho)) {
      assert.ok(esquemaConfirmadoNaApi, 'Confirme o marcador do esquema antes de gravar pela API.')
      await confirmarEsquema()
    }
    const headers = {}
    if (cookie) headers.Cookie = cookie
    if (dados) headers['Content-Type'] = 'application/json'
    const resposta = await fetch(url + caminho, {
      method: metodo, headers, body: dados ? JSON.stringify(dados) : undefined,
      redirect: 'manual', signal: AbortSignal.timeout(8000)
    })
    return { status: resposta.status, dados: await resposta.json(), cookie: resposta.headers.get('set-cookie')?.split(';')[0] }
  }

  async function autenticar(email, senha, pagina) {
    const r = await requisitar('POST', '/api/login', { dados: { email, senha } })
    assert.equal(r.status, 200)
    assert.equal(r.dados.pagina, `${pagina}.html`)
    assert.ok(r.cookie)
    return r.cookie
  }

  async function confirmarApi(cookie, email, nome) {
    const painel = await requisitar('GET', '/api/painel/administrador', { cookie })
    assert.equal(painel.status, 200)
    assert.ok(painel.dados.USUARIOS.some((u) => u.email === email && u.nome === nome), 'O marcador exclusivo do banco de testes não apareceu na API.')
    esquemaConfirmadoNaApi = true
  }

  async function escrever(sql, parametros = []) {
    await confirmarEsquema()
    return db.execute(sql, parametros)
  }

  return { db, observador, esquema: DB_NAME, porta, url, iniciarServidor, pararServidor, requisitar, escrever, autenticar, confirmarApi }
}
