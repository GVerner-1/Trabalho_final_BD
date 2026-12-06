import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derivar = promisify(scrypt)
const sessoes = new Map()
const validade = 8 * 60 * 60 * 1000
export const paginas = { Administrador: 'administrador.html', Mesario: 'mesario.html', Comissao_Organizadora: 'comissao.html' }

export class ErroNegocio extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem)
    this.status = status
  }
}

export async function protegerSenha(senha) {
  if (typeof senha !== 'string' || !senha.length || senha.length > 72) throw new ErroNegocio('Informe uma senha de até 72 caracteres.')
  const sal = randomBytes(16).toString('hex')
  const hash = await derivar(senha, sal, 64)
  return ['scrypt', sal, hash.toString('hex')].join(':')
}

function token(req) {
  return /(?:^|;\s*)sessao=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1]
}

export async function entrar(banco, dados, req, res) {
  const [linhas] = await banco.execute('SELECT idUsuario, senha, perfil FROM usuario WHERE email = ? AND ativo = 1', [String(dados.email || '').trim()])
  const usuario = linhas[0]
  const partes = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(usuario?.senha || '')
  if (!partes || typeof dados.senha !== 'string' || dados.senha.length > 72 ||
      !timingSafeEqual(await derivar(dados.senha, partes[1], 64), Buffer.from(partes[2], 'hex'))) {
    throw new ErroNegocio('E-mail ou senha incorretos, ou conta bloqueada.', 401)
  }
  for (const [id, s] of sessoes) if (s.ate <= Date.now()) sessoes.delete(id)
  sessoes.delete(token(req))
  const chave = randomBytes(32).toString('hex')
  sessoes.set(chave, { id: usuario.idUsuario, senha: usuario.senha, ate: Date.now() + validade })
  res.setHeader('Set-Cookie', 'sessao=' + chave + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800')
  return { pagina: paginas[usuario.perfil] }
}

export async function identificar(banco, req) {
  const chave = token(req)
  const sessao = sessoes.get(chave)
  if (!sessao) return null
  if (sessao.ate > Date.now()) {
    const [linhas] = await banco.execute('SELECT idUsuario AS id, email, perfil FROM usuario WHERE idUsuario = ? AND ativo = 1 AND BINARY senha = ?', [sessao.id, sessao.senha])
    if (linhas.length) return linhas[0]
  }
  sessoes.delete(chave)
  return null
}

export function sair(req, res) {
  sessoes.delete(token(req))
  res.setHeader('Set-Cookie', 'sessao=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
}

export function exigir(usuario, perfis) {
  if (!usuario) throw new ErroNegocio('Entre para acessar esta área.', 401)
  if (!perfis.includes(usuario.perfil)) throw new ErroNegocio('Seu perfil não permite esta operação.', 403)
}
