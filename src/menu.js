import mysql from 'mysql2/promise'
import { fecharEntrada, ler } from './entrada.js'
import { excluirTime, listarTimes, salvarTime } from './times.js'
import { consultarElenco, excluirAtleta, salvarAtleta } from './atletas.js'

async function executar() {
  const banco = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'futsal_db'
  })

  const acoes = {
    1: () => salvarTime(banco),
    2: () => listarTimes(banco),
    3: () => salvarTime(banco, true),
    4: () => excluirTime(banco),
    5: () => salvarAtleta(banco),
    6: () => consultarElenco(banco),
    7: () => salvarAtleta(banco, true),
    8: () => excluirAtleta(banco)
  }

  try {
    while (true) {
      console.log('\nTIMES                         ATLETAS')
      console.log('1. Cadastrar time             5. Cadastrar atleta')
      console.log('2. Listar times               6. Consultar elenco')
      console.log('3. Editar time                7. Editar atleta')
      console.log('4. Excluir time               8. Excluir atleta')
      console.log('0. Sair')
      const opcao = await ler('Opção')
      if (opcao === '0') break
      if (!Object.hasOwn(acoes, opcao)) {
        console.log('Escolha uma opção de 0 a 8.')
        continue
      }
      try {
        await acoes[opcao]()
      } catch (erro) {
        if (erro.code === 'ER_DUP_ENTRY') {
          console.log(opcao === '1' || opcao === '3' ? 'Essa sigla já está cadastrada.' : 'Essa matrícula ou camisa já está cadastrada.')
        }
        else if (erro.code === 'ER_ROW_IS_REFERENCED_2') console.log('Exclusão bloqueada. Há registros vinculados a este cadastro.')
        else if (erro.fatal || erro.message === 'Entrada encerrada.') throw erro
        else console.log(erro.message)
      }
    }
  } finally {
    await banco.end()
  }
}

try {
  await executar()
} catch (erro) {
  if (erro.message !== 'Entrada encerrada.') {
    console.error('Confira a conexão com o MySQL e o arquivo .env.', erro.message)
    process.exitCode = 1
  }
} finally {
  fecharEntrada()
}
