import { inteiro, texto } from './entrada.js'

export async function listarTimes(banco) {
  const [times] = await banco.execute('SELECT idTime, nome, sigla, curso FROM time ORDER BY nome, idTime')
  if (times.length) console.table(times)
  else console.log('Nenhum time cadastrado.')
}

export async function salvarTime(banco, editar = false) {
  let time = {}
  if (editar) {
    const id = await inteiro('ID do time')
    const [times] = await banco.execute('SELECT * FROM time WHERE idTime = ?', [id])
    if (!times.length) throw new Error('Time não encontrado.')
    time = times[0]
  }

  const nome = await texto('Nome do time', 100, time.nome)
  const sigla = await texto('Sigla', 3, time.sigla)
  const curso = await texto('Curso', 100, time.curso)

  if (editar) {
    const [resultado] = await banco.execute(
      'UPDATE time SET nome = ?, sigla = ?, curso = ? WHERE idTime = ?',
      [nome, sigla, curso, time.idTime]
    )
    if (!resultado.affectedRows) throw new Error('Time não encontrado.')
    console.log('Time atualizado.')
  } else {
    const [resultado] = await banco.execute(
      'INSERT INTO time (nome, sigla, curso) VALUES (?, ?, ?)', [nome, sigla, curso]
    )
    console.log(`Time cadastrado com ID ${resultado.insertId}.`)
  }
}

export async function excluirTime(banco) {
  const id = await inteiro('ID do time')
  const [resultado] = await banco.execute('DELETE FROM time WHERE idTime = ?', [id])
  console.log(resultado.affectedRows ? 'Time excluído.' : 'Time não encontrado.')
}
