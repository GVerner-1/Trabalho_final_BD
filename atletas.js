import { inteiro, ler, texto } from './entrada.js'

export async function consultarElenco(banco) {
  const id = await inteiro('ID do time')
  const [times] = await banco.execute('SELECT nome FROM time WHERE idTime = ?', [id])
  if (!times.length) throw new Error('Time não encontrado.')

  const [atletas] = await banco.execute(
    `SELECT idAtleta, nome, matricula, numero_camisa, posicao
     FROM atleta WHERE idTime = ? ORDER BY numero_camisa, nome`, [id]
  )
  console.log(`Elenco de ${times[0].nome} (${atletas.length}/15)`)
  if (atletas.length) console.table(atletas)
  else console.log('Nenhum atleta inscrito.')
}

export async function salvarAtleta(banco, editar = false) {
  let atleta = {}
  if (editar) {
    const id = await inteiro('ID do atleta')
    const [atletas] = await banco.execute('SELECT * FROM atleta WHERE idAtleta = ?', [id])
    if (!atletas.length) throw new Error('Atleta não encontrado.')
    atleta = atletas[0]
  }

  const idTime = await inteiro('ID do time', 2147483647, atleta.idTime)
  const nome = await texto('Nome do atleta', 100, atleta.nome)
  const matricula = await texto('Matrícula', 20, atleta.matricula)
  const camisa = await inteiro('Número da camisa', 99, atleta.numero_camisa)
  const entrada = await ler('Posição (Goleiro, Fixo, Ala ou Pivô)', atleta.posicao)
  const posicoes = { goleiro: 'Goleiro', fixo: 'Fixo', ala: 'Ala', pivo: 'Pivo', pivô: 'Pivo' }
  const chave = entrada.toLowerCase()
  if (!Object.hasOwn(posicoes, chave)) throw new Error('Posição inválida.')
  const dados = [idTime, nome, matricula, camisa, posicoes[chave]]

  await banco.beginTransaction()
  try {
    const [times] = await banco.execute('SELECT idTime FROM time WHERE idTime = ? FOR UPDATE', [idTime])
    if (!times.length) throw new Error('Time não encontrado.')

    const [elenco] = await banco.execute(
      'SELECT idAtleta, numero_camisa FROM atleta WHERE idTime = ?', [idTime]
    )
    const colegas = elenco.filter(colega => colega.idAtleta !== atleta.idAtleta)
    if (colegas.length >= 15) throw new Error('O time já tem 15 atletas.')
    if (colegas.some(colega => colega.numero_camisa === camisa)) {
      throw new Error('Essa camisa já pertence a outro atleta do time.')
    }

    let mensagem
    if (editar) {
      const [resultado] = await banco.execute(
        `UPDATE atleta SET idTime = ?, nome = ?, matricula = ?, numero_camisa = ?, posicao = ?
         WHERE idAtleta = ?`, [...dados, atleta.idAtleta]
      )
      if (!resultado.affectedRows) throw new Error('Atleta não encontrado.')
      mensagem = 'Atleta atualizado.'
    } else {
      const [resultado] = await banco.execute(
        'INSERT INTO atleta (idTime, nome, matricula, numero_camisa, posicao) VALUES (?, ?, ?, ?, ?)', dados
      )
      mensagem = `Atleta cadastrado com ID ${resultado.insertId}.`
    }
    await banco.commit()
    console.log(mensagem)
  } catch (erro) {
    await banco.rollback()
    throw erro
  }
}

export async function excluirAtleta(banco) {
  const id = await inteiro('ID do atleta')
  const [resultado] = await banco.execute('DELETE FROM atleta WHERE idAtleta = ?', [id])
  console.log(resultado.affectedRows ? 'Atleta excluído.' : 'Atleta não encontrado.')
}
