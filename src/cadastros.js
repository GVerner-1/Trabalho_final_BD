import { ErroNegocio, exigir, protegerSenha } from './acesso.js'

const entidades = {
  usuarios: ['usuario', ['idUsuario'], ['nome','email','perfil','ativo']],
  torneios: ['edicao_torneio', ['idEdicao_torneio'], ['nome_torneio','semestre_ano','data_inicio','data_fim','duracao_partida','tipo_cronometro']],
  inscricoes: ['inscricao_equipe', ['idEdicao_torneio','idTime'], ['idEdicao_torneio','idTime','grupo','classificado']],
  partidas: ['partida', ['idPartida'], ['idEdicao_torneio','idTime1','idTime2','data_hora','quadra','fase','gols_time1','gols_time2','penaltis_time1','penaltis_time2']],
  sumula: ['sumula_evento', ['idSumula_evento'], ['idPartida','idAtleta','tipo_evento','periodo','minuto_jogo','motivo_ocorrencia','jogos_suspensao','status_suspensao']],
  arbitros: ['arbitro', ['idArbitro'], ['nome','cpf','telefone']],
  escalas: ['partida_arbitro', ['idPartida','idArbitro'], ['idPartida','idArbitro','funcao']]
}
const comprimentos = { nome:100,email:100, nome_torneio:100,semestre_ano:10,grupo:10,quadra:100,motivo_ocorrencia:150,telefone:20,cpf:11 }
const opcoes = {
  perfil:['Administrador','Comissao_Organizadora','Mesario'], tipo_cronometro:['Continuo','Paralisado'],
  fase:['Grupos','Oitavas','Quartas','Semifinal','Final','Jogo_Extra'],funcao:['Arbitro_Principal','Arbitro_Auxiliar','Anotador_Cronometrista'],
  periodo:['1° Tempo','2° Tempo','Prorrogação','Pênaltis'],tipo_evento:['Gol','Cartao_Amarelo','Cartao_Vermelho','Falta'],
  status_suspensao:['Nao_aplicavel','Pendente','Cumprida']
}
const camposPlacar = ['gols_time1','gols_time2','penaltis_time1','penaltis_time2']
const camposAgenda = ['idEdicao_torneio', 'idTime1', 'idTime2', 'data_hora', 'quadra']
const chaveAgenda = "SHA2(CONCAT(DATABASE(), ':copa-ufes:agenda'), 256)"

function horarioNormalizado(horario) {
  const texto = String(horario ?? '').replace(' ', 'T')
  return texto.length === 16 ? texto + ':00' : texto
}

function prepararHorario(partida, duracao) {
  const horario = horarioNormalizado(partida.data_hora)
  const inicio = Date.parse(`${horario}Z`)
  if (!Number.isFinite(inicio) || new Date(inicio).toISOString().slice(0, 19) !== horario) {
    throw new ErroNegocio('Informe uma data e hora válidas para a partida.')
  }
  return { ...partida, inicio, fim: inicio + Number(duracao) * 60_000 }
}

async function consultarAgenda(conexao) {
  const [partidas] = await conexao.query(`
    SELECT p.idPartida, p.idEdicao_torneio, p.idTime1, p.idTime2, p.data_hora, p.quadra, e.duracao_partida
    FROM partida p JOIN edicao_torneio e USING (idEdicao_torneio)
    ORDER BY p.data_hora, p.idPartida`)
  const [escalas] = await conexao.query('SELECT idPartida, idArbitro FROM partida_arbitro')
  const arbitros = new Map()
  for (const escala of escalas) {
    if (!arbitros.has(escala.idPartida)) arbitros.set(escala.idPartida, new Set())
    arbitros.get(escala.idPartida).add(escala.idArbitro)
  }
  return partidas.map((partida) => ({
    ...prepararHorario(partida, partida.duracao_partida),
    arbitros: arbitros.get(partida.idPartida) ?? new Set()
  }))
}

const sobrepoe = (a, b) => a.inicio < b.fim && b.inicio < a.fim
const normalizarQuadra = (quadra) => quadra.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ')

function motivoConflito(a, b) {
  if (normalizarQuadra(a.quadra) === normalizarQuadra(b.quadra)) return 'A quadra já está reservada'
  if ([a.idTime1, a.idTime2].some((id) => id === b.idTime1 || id === b.idTime2)) return 'Uma das equipes já tem jogo nesse horário'
  if ([...a.arbitros].some((id) => b.arbitros.has(id))) return 'Um árbitro já está escalado nesse horário'
  return ''
}

function informarConflito(motivo, partida) {
  const [data, hora] = horarioNormalizado(partida.data_hora).split('T')
  throw new ErroNegocio(`${motivo}. Conflito com a partida #${partida.idPartida}, em ${data.split('-').reverse().join('/')} às ${hora.slice(0, 5)}, na quadra ${partida.quadra}.`, 409)
}

async function validarInscricoesDaPartida(conexao, registro) {
  const { idEdicao_torneio, idTime1, idTime2 } = registro
  if (!idEdicao_torneio || !idTime1 || !idTime2) throw new ErroNegocio('Selecione a edição e as duas equipes da partida.')
  const [[edicao]] = await conexao.execute(`
    SELECT e.duracao_partida, i1.idTime AS time1_inscrito, i2.idTime AS time2_inscrito
    FROM edicao_torneio e
    LEFT JOIN inscricao_equipe i1 ON i1.idEdicao_torneio = e.idEdicao_torneio AND i1.idTime = ?
    LEFT JOIN inscricao_equipe i2 ON i2.idEdicao_torneio = e.idEdicao_torneio AND i2.idTime = ?
    WHERE e.idEdicao_torneio = ?
    LOCK IN SHARE MODE`, [idTime1, idTime2, idEdicao_torneio])
  if (!edicao) throw new ErroNegocio('Escolha um torneio válido.')
  if (edicao.time1_inscrito === null) throw new ErroNegocio('O Time 1 não está inscrito na edição selecionada.', 409)
  if (edicao.time2_inscrito === null) throw new ErroNegocio('O Time 2 não está inscrito na edição selecionada.', 409)
  return edicao.duracao_partida
}

async function validarHorarioPartida(conexao, registro, duracao) {
  if (!registro.quadra) throw new ErroNegocio('Informe a quadra da partida.')
  const partida = prepararHorario(registro, duracao)
  const agenda = await consultarAgenda(conexao)
  partida.idTime1 = Number(partida.idTime1)
  partida.idTime2 = Number(partida.idTime2)
  partida.arbitros = agenda.find((p) => p.idPartida === partida.idPartida)?.arbitros ?? new Set()
  for (const outra of agenda) {
    if (outra.idPartida === partida.idPartida || !sobrepoe(partida, outra)) continue
    const motivo = motivoConflito(partida, outra)
    if (motivo) informarConflito(motivo, outra)
  }
}

async function validarHorarioArbitro(conexao, registro) {
  const agenda = await consultarAgenda(conexao)
  const partida = agenda.find((p) => p.idPartida === Number(registro.idPartida))
  if (!partida) throw new ErroNegocio('Escolha uma partida válida.')
  const conflito = agenda.find((outra) => outra.idPartida !== partida.idPartida
    && outra.arbitros.has(Number(registro.idArbitro)) && sobrepoe(partida, outra))
  if (conflito) informarConflito('Este árbitro já está escalado nesse horário', conflito)
}

async function validarAumentoDeDuracao(conexao, idEdicao, duracao) {
  const agenda = await consultarAgenda(conexao)
  for (const partida of agenda) {
    if (partida.idEdicao_torneio !== idEdicao) continue
    const partidaAjustada = { ...partida, fim: partida.inicio + duracao * 60_000 }
    for (const outra of agenda) {
      if (outra.idPartida === partida.idPartida || sobrepoe(partida, outra)) continue
      const outraAjustada = outra.idEdicao_torneio === idEdicao
        ? { ...outra, fim: outra.inicio + duracao * 60_000 }
        : outra
      if (!sobrepoe(partidaAjustada, outraAjustada)) continue
      const motivo = motivoConflito(partidaAjustada, outraAjustada)
      if (motivo) informarConflito(`A nova duração cria um conflito: ${motivo.toLowerCase()}`, outra)
    }
  }
}

function conferir(dados) {
  for (const [campo, valor] of Object.entries(dados)) {
    if (campo in comprimentos && (typeof valor !== 'string' || (!valor.trim() && campo !== 'motivo_ocorrencia') || [...valor].length > comprimentos[campo])) {
      if (!(campo === 'motivo_ocorrencia' && valor === null)) throw new ErroNegocio('Confira o campo ' + campo + '.')
    }
    if (campo in opcoes && !opcoes[campo].includes(valor)) throw new ErroNegocio('Opção inválida em ' + campo + '.')
    if (/^(id[A-Z]|gols_|penaltis_|minuto_jogo|jogos_suspensao|duracao_partida|classificado|ativo)/.test(campo)) {
      if (campo.startsWith('penaltis_') && valor === null) continue
      if (!/^\d+$/.test(String(valor)) || Number(valor) > 2147483647 || (campo.startsWith('id') && !Number(valor))) throw new ErroNegocio('Valor inválido em ' + campo + '.')
    }
  }
  if (dados.cpf !== undefined && !/^\d{11}$/.test(dados.cpf)) throw new ErroNegocio('O CPF deve conter 11 dígitos.')
  if (dados.email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dados.email)) throw new ErroNegocio('Informe um e-mail válido.')
  if (dados.duracao_partida !== undefined && ![15,20,30,40].includes(Number(dados.duracao_partida))) throw new ErroNegocio('Duração inválida.')
  if (dados.data_fim < dados.data_inicio) throw new ErroNegocio('Confira as datas do torneio.')
  if (dados.idTime1 && Number(dados.idTime1) === Number(dados.idTime2)) throw new ErroNegocio('Escolha dois times diferentes.')
  if ('penaltis_time1' in dados || 'penaltis_time2' in dados) {
    const {penaltis_time1:a,penaltis_time2:b} = dados
    if ((a == null) !== (b == null) || (a != null && Number(a) === Number(b))) throw new ErroNegocio('Informe os dois placares de pênaltis com um vencedor.')
  }
  if ('jogos_suspensao' in dados && (![0,1,2].includes(Number(dados.jogos_suspensao)) || (Number(dados.jogos_suspensao) === 0) !== (dados.status_suspensao === 'Nao_aplicavel'))) throw new ErroNegocio('Confira os jogos e a situação da suspensão.')
}

export async function alterarCadastro(banco, recurso, metodo, ids, corpo, usuario) {
  const config = entidades[recurso]
  if (!Object.hasOwn(entidades, recurso)) throw new ErroNegocio('Cadastro não encontrado.',404)
  const [tabela, chaves, campos] = config
  const perfis = ['Administrador']
  if (['torneios','partidas','arbitros','inscricoes','escalas'].includes(recurso) || (recurso === 'sumula' && metodo === 'PUT')) perfis.push('Comissao_Organizadora')
  if (recurso === 'sumula' || (recurso === 'partidas' && metodo === 'PUT')) perfis.push('Mesario')
  exigir(usuario, perfis)
  const novo = metodo === 'POST'
  if (ids.length !== (novo ? 0 : chaves.length)) throw new ErroNegocio('Identificador inválido.',404)
  const onde = chaves.map(c => c + ' = ?').join(' AND ')
  const alteraHorario = recurso === 'partidas' && (novo || camposAgenda.some((campo) => Object.hasOwn(corpo, campo)))
  const alteraDuracao = recurso === 'torneios' && !novo && Object.hasOwn(corpo, 'duracao_partida')
  const alteraAgenda = metodo !== 'DELETE' && (alteraHorario || alteraDuracao || recurso === 'escalas')
  const conexao = await banco.getConnection()
  let agendaBloqueada = false
  let transacaoAberta = false
  try {
    // Quadras, equipes e árbitros podem ser compartilhados por edições diferentes.
    if (alteraAgenda) {
      const [[{ bloqueada }]] = await conexao.query(`SELECT GET_LOCK(${chaveAgenda}, 5) AS bloqueada`)
      if (bloqueada !== 1) throw new ErroNegocio('A agenda está sendo atualizada. Tente novamente.', 409)
      agendaBloqueada = true
    }
    await conexao.beginTransaction()
    transacaoAberta = true
    let anterior = {}
    if (!novo) {
      const [linhas] = await conexao.execute('SELECT * FROM ' + tabela + ' WHERE ' + onde + ' FOR UPDATE',ids)
      if (!linhas.length) throw new ErroNegocio('Registro não encontrado.',404)
      anterior = linhas[0]
    }
    if (recurso === 'sumula' && usuario.perfil === 'Comissao_Organizadora') {
      if (Object.keys(corpo).length !== 1 || Number(corpo.jogos_suspensao) !== 2) throw new ErroNegocio('A comissão só pode agravar a suspensão.',403)
      if (anterior.tipo_evento !== 'Cartao_Vermelho' || anterior.jogos_suspensao !== 1) throw new ErroNegocio('Escolha um cartão vermelho com suspensão de um jogo.',409)
    }
    if (recurso === 'sumula' && usuario.perfil === 'Mesario' && metodo !== 'DELETE') {
      if (anterior.jogos_suspensao === 2) {
        for (const campo of ['jogos_suspensao','idAtleta','idPartida','tipo_evento']) {
          if (Object.hasOwn(corpo,campo) && String(corpo[campo]) !== String(anterior[campo])) throw new ErroNegocio('Preserve a decisão disciplinar vinculada a este evento.',403)
        }
      } else if (Number(corpo.jogos_suspensao) > 1) throw new ErroNegocio('O agravamento é atribuição da comissão.',403)
    }
    if (metodo === 'DELETE') {
      if (recurso === 'inscricoes') {
        const [partidas] = await conexao.execute(`
          SELECT idPartida FROM partida
          WHERE idEdicao_torneio = ? AND (idTime1 = ? OR idTime2 = ?)
          LIMIT 1`, [anterior.idEdicao_torneio, anterior.idTime, anterior.idTime])
        if (partidas.length) throw new ErroNegocio('Esta inscrição não pode ser excluída porque a equipe tem partidas nesta edição.', 409)
      }
      await conexao.execute('DELETE FROM ' + tabela + ' WHERE ' + onde,ids)
    } else {
      const dados = {}
      for (const campo of campos) {
        if (!Object.hasOwn(corpo,campo)) continue
        if (usuario.perfil === 'Mesario' && recurso === 'partidas' && !camposPlacar.includes(campo)) throw new ErroNegocio('Campo reservado à organização.',403)
        if (usuario.perfil === 'Comissao_Organizadora' && recurso === 'partidas' && /^(gols|penaltis)_/.test(campo)) throw new ErroNegocio('O placar é registrado pelo mesário ou administrador.',403)
        dados[campo] = typeof corpo[campo] === 'string' ? corpo[campo].trim() : corpo[campo]
        if (campo.startsWith('penaltis_') && dados[campo] === '') dados[campo] = null
      }
      if (recurso === 'usuarios' && (novo || Object.hasOwn(corpo,'senha'))) dados.senha = await protegerSenha(corpo.senha)
      if (usuario.perfil === 'Comissao_Organizadora' && recurso === 'sumula') dados.status_suspensao = 'Pendente'
      if (recurso === 'sumula' && usuario.perfil === 'Mesario' && (dados.tipo_evento ?? anterior.tipo_evento) === 'Cartao_Vermelho' && !Number(dados.jogos_suspensao ?? anterior.jogos_suspensao)) {
        dados.jogos_suspensao = 1
        dados.status_suspensao = 'Pendente'
      }
      const registro = {...anterior,...dados}
      conferir(registro)
      const horarioMudou = alteraHorario && (novo || camposAgenda.some((campo) => (
        campo === 'data_hora'
          ? horarioNormalizado(registro[campo]) !== horarioNormalizado(anterior[campo])
          : String(registro[campo]) !== String(anterior[campo])
      )))
      if (recurso === 'partidas') {
        const duracao = await validarInscricoesDaPartida(conexao, registro)
        if (horarioMudou) await validarHorarioPartida(conexao, registro, duracao)
      }
      if (alteraDuracao && Number(registro.duracao_partida) > Number(anterior.duracao_partida)) {
        await validarAumentoDeDuracao(conexao, anterior.idEdicao_torneio, Number(registro.duracao_partida))
      }
      if (recurso === 'escalas' && (novo || chaves.some((campo) => String(registro[campo]) !== String(anterior[campo])))) {
        await validarHorarioArbitro(conexao, registro)
      }
      if (recurso === 'sumula') {
        const [vinculo] = await conexao.execute('SELECT a.idAtleta FROM atleta a JOIN partida p ON a.idTime IN (p.idTime1,p.idTime2) WHERE a.idAtleta=? AND p.idPartida=? FOR UPDATE',[registro.idAtleta ?? null, registro.idPartida ?? null])
        if (!vinculo.length && (novo || Number(registro.idAtleta) !== anterior.idAtleta || Number(registro.idPartida) !== anterior.idPartida)) throw new ErroNegocio('Escolha um atleta de uma das equipes da partida.')
      }
      if (recurso === 'escalas' && registro.funcao === 'Arbitro_Principal') {
        await conexao.execute('SELECT idPartida FROM partida WHERE idPartida=? FOR UPDATE',[registro.idPartida])
        const [principais] = await conexao.execute("SELECT idArbitro FROM partida_arbitro WHERE idPartida=? AND funcao='Arbitro_Principal' FOR UPDATE",[registro.idPartida])
        if (principais.some(a => novo || Number(ids[0]) !== Number(registro.idPartida) || Number(ids[1]) !== a.idArbitro)) throw new ErroNegocio('Esta partida já tem árbitro principal.',409)
      }
      const colunas = Object.keys(dados)
      if (!colunas.length) throw new ErroNegocio('Informe os campos do cadastro.')
      const valores = Object.values(dados)
      if (novo) await conexao.execute('INSERT INTO ' + tabela + ' (' + colunas.join(',') + ') VALUES (' + colunas.map(() => '?').join(',') + ')',valores)
      else await conexao.execute('UPDATE ' + tabela + ' SET ' + colunas.map(c => c + '=?').join(',') + ' WHERE ' + onde,[...valores,...ids])
    }
    await conexao.commit()
    return { mensagem: metodo === 'DELETE' ? 'Registro excluído.' : 'Registro salvo.' }
  } catch (erro) {
    if (transacaoAberta) await conexao.rollback()
    throw erro
  } finally {
    if (agendaBloqueada) {
      try {
        await conexao.query(`SELECT RELEASE_LOCK(${chaveAgenda})`)
      } catch {
        conexao.destroy()
      }
    }
    conexao.release()
  }
}
