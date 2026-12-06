import { exigir } from './acesso.js'

export async function consultarPainel(banco, pagina, usuario) {
  const perfis = { administrador: 'Administrador', comissao: 'Comissao_Organizadora', mesario: 'Mesario' }
  const visitante = pagina === 'visitante'
  if (!visitante) exigir(usuario, [perfis[pagina]])
  const admin = pagina === 'administrador'
  const comissao = pagina === 'comissao'
  const conexao = await banco.getConnection()
  try {
    await conexao.beginTransaction()
    const linhas = async sql => (await conexao.query(sql))[0]
    const dados = { email: visitante ? null : usuario.email }
    dados.TIMES = await linhas('SELECT idTime AS id, nome, sigla, curso FROM time ORDER BY nome, idTime')
    dados.ATLETAS = await linhas('SELECT idAtleta,idTime,nome,numero_camisa,posicao' + (admin || comissao ? ',matricula' : '') + ' FROM atleta ORDER BY numero_camisa,nome')
    dados.EDICOES = await linhas('SELECT idEdicao_torneio AS id,nome_torneio,semestre_ano,data_inicio,data_fim,duracao_partida,tipo_cronometro FROM edicao_torneio ORDER BY data_inicio DESC,id DESC')
    dados.PARTIDAS = await linhas("SELECT idPartida AS id,idEdicao_torneio,idTime1,idTime2,DATE_FORMAT(data_hora,'%Y-%m-%dT%H:%i:%s') AS data_hora,quadra,fase,gols_time1,gols_time2,penaltis_time1,penaltis_time2, data_hora <= NOW() AS encerrada FROM partida ORDER BY data_hora,id")
    const inscricoes = await linhas('SELECT idEdicao_torneio,idTime' + (admin || comissao || visitante ? ',grupo,classificado' : '') + ' FROM inscricao_equipe')
    if (!visitante) {
      dados.INSCRICOES = inscricoes
      dados.EVENTOS = await linhas('SELECT idSumula_evento AS id,idPartida,idAtleta,tipo_evento,periodo,minuto_jogo,motivo_ocorrencia,jogos_suspensao,status_suspensao FROM sumula_evento ORDER BY id')
      dados.ARBITROS = await linhas('SELECT idArbitro AS id,nome' + (admin || comissao ? ',cpf,telefone' : '') + ' FROM arbitro ORDER BY nome')
      dados.ESCALAS = await linhas('SELECT idPartida,idArbitro,funcao FROM partida_arbitro')
    }
    if (admin) {
      dados.USUARIOS = await linhas('SELECT idUsuario AS id,nome,email,perfil,ativo FROM usuario ORDER BY nome')
    }
    if (admin || visitante) {
      const gols = await linhas("SELECT p.idEdicao_torneio AS torneio,e.idAtleta,COUNT(*) AS gols FROM sumula_evento e JOIN partida p USING(idPartida) WHERE e.tipo_evento='Gol' AND p.data_hora <= NOW() GROUP BY p.idEdicao_torneio,e.idAtleta")
      dados.ARTILHARIA = {}
      for (const g of gols) (dados.ARTILHARIA[g.torneio] ??= []).push([g.idAtleta, g.gols])
      dados.CLASSIFICACAO = classificar(inscricoes, dados.PARTIDAS)
    }
    await conexao.commit()
    return dados
  } catch (erro) {
    await conexao.rollback()
    throw erro
  } finally {
    conexao.release()
  }
}

function classificar(inscricoes, partidas) {
  const porEdicao = {}
  const equipes = new Map()
  for (const i of inscricoes) {
    const linha = { ...i, pts: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0 }
    ;(porEdicao[i.idEdicao_torneio] ??= []).push(linha)
    equipes.set(i.idEdicao_torneio + '/' + i.idTime, linha)
  }
  for (const p of partidas) {
    if (!p.encerrada || p.fase !== 'Grupos') continue
    const placares = [[p.idTime1, p.gols_time1, p.gols_time2], [p.idTime2, p.gols_time2, p.gols_time1]]
    for (const [time, pro, contra] of placares) {
      const linha = equipes.get(p.idEdicao_torneio + '/' + time)
      if (!linha) continue
      linha.j++
      linha.gp += pro
      linha.gc += contra
      linha.sg += pro - contra
      if (pro > contra) { linha.v++; linha.pts += 3 }
      else if (pro === contra) { linha.e++; linha.pts++ }
      else linha.d++
    }
  }
  for (const grupo of Object.values(porEdicao)) grupo.sort((a, b) => a.grupo.localeCompare(b.grupo) || b.pts-a.pts || b.v-a.v || b.sg-a.sg || b.gp-a.gp || a.idTime-b.idTime)
  return porEdicao
}
