import mysql from 'mysql2/promise'
import { readFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { protegerSenha } from './acesso.js'

const banco = await mysql.createConnection({
  host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root', password: process.env.DB_PASSWORD || ''
})
try {
  const nome = process.env.DB_NAME || 'futsal_db'
  await banco.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [nome])
  await banco.query('USE ??', [nome])
  const ddl = await readFile(new URL('../sql/ddl_futsal.sql', import.meta.url), 'utf8')
  for (const comando of ddl.split(';').map(sql => sql.trim())) {
    if (comando.startsWith('CREATE TABLE ')) await banco.query(comando.replace('CREATE TABLE ', 'CREATE TABLE IF NOT EXISTS '))
  }
  if (process.argv.includes('--contas-teste')) {
    const contas = [
      ['Administrador','admin','Administrador'],
      ['Comissão organizadora','comissao','Comissao_Organizadora'],
      ['Mesário','mesario','Mesario']
    ]
    await banco.beginTransaction()
    try {
      for (const [nomeConta,login,perfil] of contas) {
        const email = `${login}@ufes.br`
        const senha = await protegerSenha(`${login}1234`)
        await banco.execute('INSERT INTO usuario (nome,email,senha,perfil,ativo) VALUES (?,?,?,?,1) ON DUPLICATE KEY UPDATE perfil=?, senha=?, ativo=1',[nomeConta,email,senha,perfil,perfil,senha])
      }
      await banco.commit()
      console.log('As três contas de teste estão ativas.')
    } catch (erro) {
      await banco.rollback()
      throw erro
    }
  } else if (process.argv.includes('--somente-tabelas')) {
    console.log('Tabelas do campeonato prontas.')
  } else {
    const email = process.argv[2] || 'admin@ufes.br'
    const [existentes] = await banco.execute('SELECT idUsuario FROM usuario WHERE email = ?', [email])
    if (existentes.length) console.log('Estrutura pronta. A conta informada já existe.')
    else {
      const senha = randomBytes(12).toString('base64url')
      await banco.execute("INSERT INTO usuario (nome,email,senha,perfil,ativo) VALUES (?,?,?,'Administrador',1)", ['Administrador', email, await protegerSenha(senha)])
      console.log('Estrutura pronta. Guarde a senha inicial do administrador.\nE-mail: %s\nSenha: %s', email, senha)
    }
  }
} finally {
  await banco.end()
}
