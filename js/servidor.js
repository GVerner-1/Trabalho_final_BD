import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'

const PASTA_WEB = fileURLToPath(new URL('../web/', import.meta.url))
const PORTA = Number(process.env.PORT || 3000)
const MAX_ATLETAS = 15
const POSICOES = { goleiro: 'Goleiro', fixo: 'Fixo', ala: 'Ala', pivo: 'Pivo', pivô: 'Pivo' }
const TIPOS = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' }

const banco = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'futsal_db',
  connectionLimit: 5
})

class ErroNegocio extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem)
    this.status = status
  }
}

// ---------- validação (mesmos limites do menu de terminal) ----------
function texto(campo, valor, limite) {
  const v = String(valor ?? '').trim()
  if (!v || [...v].length > limite) throw new ErroNegocio(`${campo} deve ter entre 1 e ${limite} caracteres.`)
  return v
}

function inteiro(campo, valor, maximo = 2147483647) {
  const n = Number(valor)
  if (!Number.isInteger(n) || n < 1 || n > maximo) throw new ErroNegocio(`${campo} deve ser um inteiro entre 1 e ${maximo}.`)
  return n
}

const dadosTime = (c) => [texto('Nome', c.nome, 100), texto('Sigla', c.sigla, 3).toUpperCase(), texto('Curso', c.curso, 100)]

// ---------- atleta: a transação garante a última vaga do elenco ----------
async function salvarAtleta(corpo, id) {
  const idTime = inteiro('Time', corpo.idTime)
  const nome = texto('Nome do atleta', corpo.nome, 100)
  const matricula = texto('Matrícula', corpo.matricula, 10)
  const camisa = inteiro('Número da camisa', corpo.numero_camisa, 99)
  const posicao = POSICOES[String(corpo.posicao ?? '').toLowerCase()]
  if (!posicao) throw new ErroNegocio('Posição inválida.')

  const conexao = await banco.getConnection()
  try {
    await conexao.beginTransaction()
    const [times] = await conexao.execute('SELECT idTime FROM time WHERE idTime = ? FOR UPDATE', [idTime])
    if (!times.length) throw new ErroNegocio('Time não encontrado.', 404)

    const [elenco] = await conexao.execute('SELECT idAtleta, numero_camisa FROM atleta WHERE idTime = ?', [idTime])
    const colegas = elenco.filter((c) => c.idAtleta !== id)
    if (colegas.length >= MAX_ATLETAS) throw new ErroNegocio(`O time já tem ${MAX_ATLETAS} atletas.`, 409)
    if (colegas.some((c) => c.numero_camisa === camisa)) throw new ErroNegocio('Essa camisa já pertence a outro atleta do time.', 409)

    const dados = [idTime, nome, matricula, camisa, posicao]
    if (id) {
      const [r] = await conexao.execute(
        'UPDATE atleta SET idTime = ?, nome = ?, matricula = ?, numero_camisa = ?, posicao = ? WHERE idAtleta = ?',
        [...dados, id]
      )
      if (!r.affectedRows) throw new ErroNegocio('Atleta não encontrado.', 404)
    } else {
      const [r] = await conexao.execute(
        'INSERT INTO atleta (idTime, nome, matricula, numero_camisa, posicao) VALUES (?, ?, ?, ?, ?)', dados
      )
      id = r.insertId
    }
    await conexao.commit()
    return id
  } catch (erro) {
    await conexao.rollback()
    throw erro
  } finally {
    conexao.release()
  }
}

// ---------- rotas da API ----------
const rotas = []
const rota = (metodo, caminho, funcao) => rotas.push({ metodo, regex: new RegExp(`^${caminho}$`), funcao })

rota('GET', '/api/times', async () => {
  const [times] = await banco.execute(
    `SELECT t.idTime, t.nome, t.sigla, t.curso, COUNT(a.idAtleta) AS atletas
     FROM time t LEFT JOIN atleta a ON a.idTime = t.idTime
     GROUP BY t.idTime, t.nome, t.sigla, t.curso ORDER BY t.nome, t.idTime`
  )
  return [200, times]
})

rota('POST', '/api/times', async (corpo) => {
  const [r] = await banco.execute('INSERT INTO time (nome, sigla, curso) VALUES (?, ?, ?)', dadosTime(corpo))
  return [201, { idTime: r.insertId }]
})

rota('PUT', '/api/times/(\\d+)', async (corpo, id) => {
  const [r] = await banco.execute('UPDATE time SET nome = ?, sigla = ?, curso = ? WHERE idTime = ?', [...dadosTime(corpo), id])
  if (!r.affectedRows) throw new ErroNegocio('Time não encontrado.', 404)
  return [200, { mensagem: 'Time atualizado.' }]
})

rota('DELETE', '/api/times/(\\d+)', async (_, id) => {
  const [r] = await banco.execute('DELETE FROM time WHERE idTime = ?', [id])
  if (!r.affectedRows) throw new ErroNegocio('Time não encontrado.', 404)
  return [200, { mensagem: 'Time excluído.' }]
})

rota('GET', '/api/times/(\\d+)/atletas', async (_, id) => {
  const [times] = await banco.execute('SELECT idTime, nome, sigla, curso FROM time WHERE idTime = ?', [id])
  if (!times.length) throw new ErroNegocio('Time não encontrado.', 404)
  const [atletas] = await banco.execute(
    `SELECT idAtleta, idTime, nome, matricula, numero_camisa, posicao
     FROM atleta WHERE idTime = ? ORDER BY numero_camisa, nome`, [id]
  )
  return [200, { time: times[0], atletas }]
})

rota('POST', '/api/atletas', async (corpo) => [201, { idAtleta: await salvarAtleta(corpo) }])

rota('PUT', '/api/atletas/(\\d+)', async (corpo, id) => {
  await salvarAtleta(corpo, id)
  return [200, { mensagem: 'Atleta atualizado.' }]
})

rota('DELETE', '/api/atletas/(\\d+)', async (_, id) => {
  const [r] = await banco.execute('DELETE FROM atleta WHERE idAtleta = ?', [id])
  if (!r.affectedRows) throw new ErroNegocio('Atleta não encontrado.', 404)
  return [200, { mensagem: 'Atleta excluído.' }]
})

// ---------- infraestrutura HTTP ----------
function traduzirErro(erro) {
  if (erro instanceof ErroNegocio) return [erro.status, erro.message]
  const detalhe = erro.sqlMessage ?? ''
  if (erro.code === 'ER_DUP_ENTRY') {
    if (detalhe.includes('uk_time_sigla')) return [409, 'Essa sigla já está cadastrada.']
    if (detalhe.includes('uk_atleta_matricula')) return [409, 'Essa matrícula já está cadastrada.']
    if (detalhe.includes('uk_atleta_time_camisa')) return [409, 'Essa camisa já pertence a outro atleta do time.']
    return [409, 'Já existe um cadastro com esses dados.']
  }
  if (erro.code === 'ER_ROW_IS_REFERENCED_2') return [409, 'Exclusão bloqueada: há registros vinculados (inscrições, partidas ou súmulas).']
  if (erro.code === 'ER_NO_REFERENCED_ROW_2') return [404, 'Time não encontrado.']
  if (erro.code === 'ER_DATA_TOO_LONG') return [400, 'Um dos campos excede o tamanho permitido.']
  console.error(erro)
  return [500, 'Erro interno. Confira a conexão com o MySQL.']
}

async function lerCorpo(req) {
  const partes = []
  let tamanho = 0
  for await (const parte of req) {
    tamanho += parte.length
    if (tamanho > 100_000) throw new ErroNegocio('Requisição muito grande.', 413)
    partes.push(parte)
  }
  if (!partes.length) return {}
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8'))
  } catch {
    throw new ErroNegocio('JSON inválido.')
  }
}

function enviarJson(res, status, dados) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(dados))
}

async function servirArquivo(res, caminhoUrl) {
  const nome = caminhoUrl === '/' ? 'index.html' : decodeURIComponent(caminhoUrl).replace(/^\/+/, '')
  const caminho = normalize(join(PASTA_WEB, nome))
  const tipo = TIPOS[extname(caminho)]
  if (!caminho.startsWith(PASTA_WEB) || !tipo) throw new ErroNegocio('Página não encontrada.', 404)
  let conteudo
  try {
    conteudo = await readFile(caminho)
  } catch {
    throw new ErroNegocio('Página não encontrada.', 404)
  }
  res.writeHead(200, { 'Content-Type': tipo })
  res.end(conteudo)
}

const servidor = createServer(async (req, res) => {
  try {
    const { pathname } = new URL(req.url, 'http://localhost')
    if (!pathname.startsWith('/api/')) return await servirArquivo(res, pathname)

    const encontrada = rotas.find((r) => r.metodo === req.method && r.regex.test(pathname))
    if (!encontrada) throw new ErroNegocio('Rota não encontrada.', 404)
    const ids = pathname.match(encontrada.regex).slice(1).map(Number)
    const corpo = req.method === 'POST' || req.method === 'PUT' ? await lerCorpo(req) : {}
    const [status, dados] = await encontrada.funcao(corpo, ...ids)
    enviarJson(res, status, dados)
  } catch (erro) {
    const [status, mensagem] = traduzirErro(erro)
    enviarJson(res, status, { erro: mensagem })
  }
})

try {
  await banco.query('SELECT 1')
  servidor.listen(PORTA, '127.0.0.1', () => console.log(`Sistema no ar em http://localhost:${PORTA}`))
} catch (erro) {
  console.error('Confira a conexão com o MySQL e o arquivo .env.', erro.message)
  process.exitCode = 1
  await banco.end()
}
