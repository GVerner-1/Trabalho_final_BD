import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import mysql from 'mysql2/promise'
import { entrar, sair, identificar, exigir, ErroNegocio, paginas } from './acesso.js'
import { consultarPainel } from './painel.js'
import { alterarCadastro } from './cadastros.js'

const pastaPublica = fileURLToPath(new URL('../public/', import.meta.url))
const scriptsPublicos = new Set([
  'administrador.js', 'app.js', 'comissao.js', 'comum.js',
  'login.js', 'mesario.js', 'recursos.js', 'relatorios.js', 'visitante.js'
])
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
  dateStrings: true,
  connectionLimit: 5
})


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

async function salvarAtleta(corpo, id) {
  const idTime = inteiro('Time', corpo.idTime)
  const nome = texto('Nome do atleta', corpo.nome, 100)
  const matricula = texto('Matrícula', corpo.matricula, 10)
  const camisa = inteiro('Número da camisa', corpo.numero_camisa, 99)
  const chave = String(corpo.posicao ?? '').toLowerCase()
  if (!Object.hasOwn(POSICOES, chave)) throw new ErroNegocio('Posição inválida.')
  const posicao = POSICOES[chave]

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

function traduzirErro(erro) {
  if (erro instanceof ErroNegocio) return [erro.status, erro.message]
  const detalhe = erro.sqlMessage ?? ''
  const inscricaoPartida = /fk_partida_inscricao_time([12])/.exec(detalhe)
  if (inscricaoPartida && erro.code === 'ER_NO_REFERENCED_ROW_2') {
    return [409, `O Time ${inscricaoPartida[1]} não está inscrito na edição selecionada.`]
  }
  if (inscricaoPartida && erro.code === 'ER_ROW_IS_REFERENCED_2') {
    return [409, 'A inscrição está vinculada a uma partida e não pode ser removida ou transferida.']
  }
  if (erro.code === 'ER_DUP_ENTRY') {
    if (detalhe.includes('uk_time_sigla')) return [409, 'Essa sigla já está cadastrada.']
    if (detalhe.includes('uk_atleta_matricula')) return [409, 'Essa matrícula já está cadastrada.']
    if (detalhe.includes('uk_atleta_time_camisa')) return [409, 'Essa camisa já pertence a outro atleta do time.']
    return [409, 'Já existe um cadastro com esses dados.']
  }
  if (erro.code === 'ER_ROW_IS_REFERENCED_2') return [409, 'Exclusão bloqueada: há registros vinculados (inscrições, partidas ou súmulas).']
  if (erro.code === 'ER_NO_REFERENCED_ROW_2') return [404, 'Time não encontrado.']
  if (erro.code === 'ER_DATA_TOO_LONG') return [400, 'Um dos campos excede o tamanho permitido.']
  if (['ER_NO_DEFAULT_FOR_FIELD','ER_BAD_NULL_ERROR','ER_TRUNCATED_WRONG_VALUE','ER_CHECK_CONSTRAINT_VIOLATED','WARN_DATA_TRUNCATED','ER_DATA_OUT_OF_RANGE'].includes(erro.code)) return [400, 'Confira os campos obrigatórios, as datas e os valores informados.']
  if (erro.code === 'ER_LOCK_DEADLOCK') return [409, 'Houve outra alteração simultânea. Tente novamente.']
  console.error(erro.code || erro.name)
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
    const dados = JSON.parse(Buffer.concat(partes).toString('utf8'))
    if (!dados || Array.isArray(dados) || typeof dados !== 'object') throw new Error()
    return dados
  } catch {
    throw new ErroNegocio('JSON inválido.')
  }
}

function enviarJson(res, status, dados) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
  res.end(JSON.stringify(dados))
}

async function servirArquivo(res, caminhoUrl) {
  const partes = /^\/(?:(js|css)\/)?([a-z-]+\.(html|css|js))$/.exec(caminhoUrl)
  if (!partes) throw new ErroNegocio('Página não encontrada.', 404)
  const [, prefixo, nome, extensao] = partes
  if ((prefixo && prefixo !== extensao) || (extensao === 'js' && !scriptsPublicos.has(nome))) {
    throw new ErroNegocio('Página não encontrada.', 404)
  }
  const caminho = join(pastaPublica, extensao, nome)
  const tipo = TIPOS[extname(nome)]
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
    res.setHeader('Cache-Control','no-store')
    if (!pathname.startsWith('/api/')) {
      const pagina = pathname.slice(1)
      const perfil = Object.keys(paginas).find(p => paginas[p] === pagina)
      if (pagina === 'painel' || pagina === 'index.html') {
        const conta = await identificar(banco,req)
        if (pagina === 'painel' || !['Administrador','Comissao_Organizadora'].includes(conta?.perfil)) {
          res.writeHead(303,{Location: conta ? paginas[conta.perfil] : 'login.html'})
          return res.end()
        }
      }
      if (perfil) {
        const conta = await identificar(banco,req)
        if (conta?.perfil !== perfil) {
          res.writeHead(303,{Location: conta ? paginas[conta.perfil] : 'login.html'})
          return res.end()
        }
      }
      return await servirArquivo(res, pathname === '/' ? '/login.html' : pathname)
    }
    if (!['GET','POST','PUT','DELETE'].includes(req.method)) throw new ErroNegocio('Método não permitido.',405)
    if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) throw new ErroNegocio('Origem inválida.',403)
    if (pathname === '/api/login' && req.method === 'POST') return enviarJson(res,200,await entrar(banco,await lerCorpo(req),req,res))
    if (pathname === '/api/sair' && req.method === 'POST') {
      sair(req,res)
      return enviarJson(res,200,{mensagem:'Sessão encerrada.'})
    }
    const elencos = /^\/api\/torneios\/(\d+)\/elencos$/.exec(pathname)
    if (elencos && req.method === 'GET') {
      const idEdicao = inteiro('Torneio', elencos[1])
      const [inscricoes] = await banco.execute(`
        SELECT ie.idTime, a.idAtleta, a.nome, a.numero_camisa, a.posicao
        FROM edicao_torneio e
        LEFT JOIN inscricao_equipe ie ON ie.idEdicao_torneio = e.idEdicao_torneio
        LEFT JOIN inscricao_atleta ia ON ia.idEdicao_torneio = ie.idEdicao_torneio AND ia.idTime = ie.idTime
        LEFT JOIN atleta a ON a.idAtleta = ia.idAtleta
        WHERE e.idEdicao_torneio = ?
        ORDER BY ie.idTime, a.numero_camisa, a.nome, a.idAtleta`, [idEdicao])
      if (!inscricoes.length) throw new ErroNegocio('Torneio não encontrado.', 404)
      const porTime = {}
      for (const { idTime, ...atleta } of inscricoes) {
        if (idTime === null) continue
        const elenco = porTime[idTime] ??= []
        if (atleta.idAtleta !== null) elenco.push(atleta)
      }
      return enviarJson(res, 200, porTime)
    }
    const usuario = await identificar(banco,req)
    const painel = /^\/api\/painel\/(administrador|mesario|comissao|visitante)$/.exec(pathname)
    if (painel && req.method === 'GET') return enviarJson(res,200,await consultarPainel(banco,painel[1],usuario))
    const cadastro = /^\/api\/(usuarios|torneios|inscricoes|partidas|sumula|arbitros|escalas)((?:\/\d+){0,2})$/.exec(pathname)
    if (cadastro && req.method !== 'GET') {
      const chaves = cadastro[2].split('/').filter(Boolean).map(Number)
      const corpo = req.method === 'DELETE' ? {} : await lerCorpo(req)
      return enviarJson(res,req.method === 'POST' ? 201 : 200,await alterarCadastro(banco,cadastro[1],req.method,chaves,corpo,usuario))
    }
    exigir(usuario,['Administrador','Comissao_Organizadora'])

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
