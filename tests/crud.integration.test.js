import assert from 'node:assert/strict'
import { randomBytes, randomInt } from 'node:crypto'
import { test } from 'node:test'
import { protegerSenha } from '../js/acesso.js'
import { abrirAmbiente } from './ambiente-integracao.js'
import { localizarNavegador, verificarElencoNoNavegador } from './navegador-integracao.js'

test('CRUD e integridade com MySQL isolado', { timeout: 120_000 }, async (t) => {
  const ambiente = await abrirAmbiente(t)
  const { db, observador, requisitar, escrever, autenticar, confirmarApi, iniciarServidor, pararServidor } = ambiente
  const [[{ versao }]] = await observador.query('SELECT VERSION() AS versao')
  t.diagnostic(`MySQL ${versao}; esquema ${ambiente.esquema}; API na porta ${ambiente.porta}`)

  const sufixo = randomBytes(4).toString('hex')
  const prefixo = `TESTE_CRUD_${sufixo}`
  const senha = randomBytes(16).toString('hex')
  const contas = {
    administrador: ['Administrador', `admin.${sufixo}@example.test`],
    comissao: ['Comissao_Organizadora', `comissao.${sufixo}@example.test`],
    mesario: ['Mesario', `mesario.${sufixo}@example.test`]
  }
  const hash = await protegerSenha(senha)
  for (const [perfil, email] of Object.values(contas)) {
    await escrever('INSERT INTO usuario (nome,email,senha,perfil) VALUES (?,?,?,?)', [prefixo, email, hash, perfil])
  }
  const cookies = {}
  async function entrarNosPaineis() {
    for (const [pagina, [, email]] of Object.entries(contas)) cookies[pagina] = await autenticar(email, senha, pagina)
    await confirmarApi(cookies.administrador, contas.administrador[1], prefixo)
  }
  await iniciarServidor()
  await entrarNosPaineis()

  async function http(status, metodo, caminho, dados, perfil = 'administrador') {
    const r = await requisitar(metodo, `/api/${caminho}`, { dados, cookie: cookies[perfil] })
    assert.equal(r.status, status, `${metodo} ${caminho}: ${r.dados.erro ?? 'resposta inesperada'}`)
    return r.dados
  }

  async function consultar(tabela, chave) {
    const entradas = Object.entries(chave)
    const onde = entradas.map(() => '?? = ?').join(' AND ')
    const [linhas] = await observador.query(`SELECT * FROM ?? WHERE ${onde}`, [tabela, ...entradas.flat()])
    assert.ok(linhas.length <= 1, `Mais de um registro em ${tabela}`)
    return linhas[0]
  }

  function igualCampos(registro, esperado) {
    assert.ok(registro, 'Registro esperado ausente')
    for (const [campo, valor] of Object.entries(esperado)) assert.equal(registro[campo], valor, campo)
  }

  async function criar(tabela, caminho, dados, chave, esperado = dados, perfil = 'administrador') {
    await http(201, 'POST', caminho, dados, perfil)
    const registro = await consultar(tabela, chave)
    igualCampos(registro, esperado)
    return registro
  }

  async function editar(tabela, caminho, chave, dados, perfil = 'administrador') {
    await http(200, 'PUT', caminho, dados, perfil)
    igualCampos(await consultar(tabela, chave), dados)
  }

  async function excluir(tabela, caminho, chave) {
    await http(200, 'DELETE', caminho)
    assert.equal(await consultar(tabela, chave), undefined)
  }

  const [[{ conexoes }]] = await db.query('SELECT @@foreign_key_checks AS conexoes')
  assert.equal(conexoes, 1)
  const [siglasUsadas] = await db.query('SELECT sigla FROM time')
  const siglas = new Set(siglasUsadas.map((r) => r.sigla))
  function siglaLivre() {
    assert.ok(siglas.size < 46656)
    let sigla
    do { sigla = randomInt(46656).toString(36).toUpperCase().padStart(3, '0') } while (siglas.has(sigla))
    siglas.add(sigla)
    return sigla
  }

  const edicao = { nome_torneio: prefixo, semestre_ano: '2099/1', data_inicio: '2099-04-01', data_fim: '2099-04-02', duracao_partida: 30, tipo_cronometro: 'Continuo' }
  const emailNovo = `usuario.${sufixo}@example.test`
  let a, b, c, atleta, atletaLivre, torneio, arbitro, partida, evento, usuario
  let inscricaoA, inscricaoB, escala, dadosPartida, dadosAtleta

  await t.test('Esquema tem dez tabelas, FKs compostas e regras RESTRICT', async () => {
    const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE()')
    assert.equal(total, 10)
    const [chaves] = await db.query(`
      SELECT k.COLUMN_NAME AS campo,k.REFERENCED_COLUMN_NAME AS destino,r.UPDATE_RULE AS atualizacao,r.DELETE_RULE AS exclusao
      FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
      WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME='partida' AND k.REFERENCED_TABLE_NAME='inscricao_equipe'
        AND k.CONSTRAINT_NAME IN ('fk_partida_inscricao_time1','fk_partida_inscricao_time2')
      ORDER BY k.CONSTRAINT_NAME,k.ORDINAL_POSITION`)
    assert.deepEqual(chaves.map((r) => Object.values(r)), [
      ['idEdicao_torneio', 'idEdicao_torneio', 'RESTRICT', 'RESTRICT'], ['idTime1', 'idTime', 'RESTRICT', 'RESTRICT'],
      ['idEdicao_torneio', 'idEdicao_torneio', 'RESTRICT', 'RESTRICT'], ['idTime2', 'idTime', 'RESTRICT', 'RESTRICT']
    ])
  })

  await t.test('CREATE pela API com SELECT independente nas nove entidades graváveis', async () => {
    for (const letra of ['A', 'B', 'C']) {
      const nome = `${prefixo} Time ${letra}`
      const time = await criar('time', 'times', { nome, sigla: siglaLivre(), curso: 'Teste' }, { nome }, undefined, 'comissao')
      if (letra === 'A') a = time
      else if (letra === 'B') b = time
      else c = time
    }
    torneio = await criar('edicao_torneio', 'torneios', edicao, { nome_torneio: prefixo }, edicao, 'comissao')
    const dadosArbitro = { nome: `${prefixo} Arbitro`, cpf: String(randomInt(100000000000)).padStart(11, '0'), telefone: '000000000' }
    arbitro = await criar('arbitro', 'arbitros', dadosArbitro, { cpf: dadosArbitro.cpf })
    const { idEdicao_torneio } = torneio
    inscricaoA = { idEdicao_torneio, idTime: a.idTime }
    inscricaoB = { idEdicao_torneio, idTime: b.idTime }
    for (const chave of [inscricaoA, inscricaoB]) await criar('inscricao_equipe', 'inscricoes', { ...chave, grupo: 'Grupo A' }, chave)
    dadosAtleta = { idTime: a.idTime, nome: `${prefixo} Atleta`, matricula: `TA${sufixo}`, numero_camisa: 7, posicao: 'Ala' }
    atleta = await criar('atleta', 'atletas', dadosAtleta, { matricula: dadosAtleta.matricula })
    const dadosLivre = { ...dadosAtleta, idTime: c.idTime, nome: `${prefixo} Elenco de exemplo`, matricula: `TL${sufixo}` }
    atletaLivre = await criar('atleta', 'atletas', dadosLivre, { matricula: dadosLivre.matricula })
    dadosPartida = { idEdicao_torneio, idTime1: a.idTime, idTime2: b.idTime, data_hora: '2099-04-01 10:00:00', quadra: prefixo, fase: 'Grupos' }
    partida = await criar('partida', 'partidas', dadosPartida, { quadra: prefixo }, dadosPartida, 'comissao')
    escala = { idPartida: partida.idPartida, idArbitro: arbitro.idArbitro }
    await criar('partida_arbitro', 'escalas', { ...escala, funcao: 'Arbitro_Principal' }, escala)
    const dadosEvento = { idPartida: partida.idPartida, idAtleta: atleta.idAtleta, tipo_evento: 'Cartao_Vermelho', periodo: '1\u00b0 Tempo', minuto_jogo: 4 }
    evento = await criar('sumula_evento', 'sumula', dadosEvento, { idPartida: partida.idPartida }, { ...dadosEvento, jogos_suspensao: 1, status_suspensao: 'Pendente' }, 'mesario')
    const dadosUsuario = { nome: `${prefixo} Usuario`, email: emailNovo, perfil: 'Mesario', ativo: 1 }
    usuario = await criar('usuario', 'usuarios', { ...dadosUsuario, senha }, { email: emailNovo }, dadosUsuario)
  })

  await t.test('READ da API coincide com o SELECT independente das dez entidades', async () => {
    const historico = { ...inscricaoA, idAtleta: atleta.idAtleta }
    await escrever('INSERT INTO inscricao_atleta (idEdicao_torneio,idTime,idAtleta) VALUES (?,?,?)', Object.values(historico))
    assert.ok(await consultar('inscricao_atleta', historico))
    const elencos = await http(200, 'GET', `torneios/${torneio.idEdicao_torneio}/elencos`, undefined, 'visitante')
    igualCampos(elencos[a.idTime].find((x) => x.idAtleta === atleta.idAtleta), { idAtleta: atleta.idAtleta, nome: atleta.nome, numero_camisa: atleta.numero_camisa })
    assert.ok(!Object.hasOwn(elencos[a.idTime][0], 'matricula'))
    const elenco = await http(200, 'GET', `times/${a.idTime}/atletas`)
    igualCampos(elenco.atletas.find((x) => x.idAtleta === atleta.idAtleta), await consultar('atleta', { idAtleta: atleta.idAtleta }))
    const times = await http(200, 'GET', 'times')
    igualCampos(times.find((x) => x.idTime === a.idTime), await consultar('time', { idTime: a.idTime }))
    const painel = await http(200, 'GET', 'painel/administrador')
    for (const [lista, filtro, campos] of [
      ['EDICOES', (e) => e.id === torneio.idEdicao_torneio, edicao],
      ['ARBITROS', (ar) => ar.id === arbitro.idArbitro, { nome: arbitro.nome, cpf: arbitro.cpf }],
      ['USUARIOS', (u) => u.id === usuario.idUsuario, { email: emailNovo, perfil: usuario.perfil }],
      ['INSCRICOES', (i) => i.idEdicao_torneio === torneio.idEdicao_torneio && i.idTime === a.idTime, { ...inscricaoA, grupo: 'Grupo A' }],
      ['PARTIDAS', (p) => p.id === partida.idPartida, { quadra: partida.quadra, idTime1: a.idTime, idTime2: b.idTime }],
      ['ESCALAS', (s) => s.idPartida === partida.idPartida && s.idArbitro === arbitro.idArbitro, { ...escala, funcao: 'Arbitro_Principal' }],
      ['EVENTOS', (s) => s.id === evento.idSumula_evento, { idAtleta: atleta.idAtleta, minuto_jogo: 4 }]
    ]) igualCampos(painel[lista].find(filtro), campos)
  })

  await t.test('UPDATE pela API com confirmação independente nas nove entidades graváveis', async () => {
    await editar('time', `times/${a.idTime}`, { idTime: a.idTime }, { nome: `${a.nome} Editado`, sigla: a.sigla, curso: 'Teste revisto' }, 'comissao')
    await editar('edicao_torneio', `torneios/${torneio.idEdicao_torneio}`, { idEdicao_torneio: torneio.idEdicao_torneio }, { tipo_cronometro: 'Paralisado' })
    await editar('arbitro', `arbitros/${arbitro.idArbitro}`, { idArbitro: arbitro.idArbitro }, { telefone: '111111111' })
    await editar('inscricao_equipe', `inscricoes/${torneio.idEdicao_torneio}/${a.idTime}`, inscricaoA, { classificado: 1 })
    dadosAtleta = { ...dadosAtleta, nome: `${dadosAtleta.nome} Editado`, numero_camisa: 8 }
    await editar('atleta', `atletas/${atleta.idAtleta}`, { idAtleta: atleta.idAtleta }, dadosAtleta)
    await editar('partida', `partidas/${partida.idPartida}`, { idPartida: partida.idPartida }, { gols_time1: 1 }, 'mesario')
    await editar('partida_arbitro', `escalas/${partida.idPartida}/${arbitro.idArbitro}`, escala, { funcao: 'Arbitro_Auxiliar' })
    await editar('sumula_evento', `sumula/${evento.idSumula_evento}`, { idSumula_evento: evento.idSumula_evento }, { jogos_suspensao: 2 }, 'comissao')
    await editar('usuario', `usuarios/${usuario.idUsuario}`, { idUsuario: usuario.idUsuario }, { nome: `${usuario.nome} Editado` })
  })

  const idAusente = 2147483647
  const inserirPartida = `INSERT INTO partida (idEdicao_torneio,idTime1,idTime2,data_hora,quadra,fase) VALUES (?,?,?,?,?,'Grupos')`
  function valoresPartida(idTime2) {
    return [torneio.idEdicao_torneio, a.idTime, idTime2, '2099-04-02 12:00:00', `${prefixo} Integridade`]
  }
  const erroSql = (code, errno) => ({ code, errno })

  await t.test('Equipe inexistente e equipe não inscrita bloqueadas na API e no MySQL', async () => {
    assert.equal(await consultar('time', { idTime: idAusente }), undefined)
    for (const idTime2 of [idAusente, c.idTime]) {
      const resposta = await http(409, 'POST', 'partidas', { ...dadosPartida, idTime2, quadra: `${prefixo} Integridade` })
      assert.match(resposta.erro, /Time 2/)
      await assert.rejects(escrever(inserirPartida, valoresPartida(idTime2)), erroSql('ER_NO_REFERENCED_ROW_2', 1452))
    }
    assert.equal(await consultar('partida', { quadra: `${prefixo} Integridade` }), undefined)
  })

  await t.test('Backend bloqueia partida com a mesma equipe dos dois lados', async () => {
    const resposta = await http(400, 'POST', 'partidas', { ...dadosPartida, idTime2: a.idTime, quadra: `${prefixo} Integridade` })
    assert.match(resposta.erro, /diferentes/)
    assert.equal(await consultar('partida', { quadra: `${prefixo} Integridade` }), undefined)
  })

  const rejeicaoDoGatilho = {
    code: 'ER_SIGNAL_EXCEPTION', errno: 1644, sqlState: '45000',
    sqlMessage: 'Uma partida deve possuir dois times distintos.'
  }
  await t.test('MySQL bloqueia INSERT com o mesmo time dos dois lados', async () => {
    await db.beginTransaction()
    try {
      await assert.rejects(escrever(inserirPartida, valoresPartida(a.idTime)), rejeicaoDoGatilho)
    } finally { await db.rollback() }
    assert.equal(await consultar('partida', { quadra: `${prefixo} Integridade` }), undefined)
  })

  await t.test('MySQL bloqueia UPDATE que deixa os dois times iguais', async () => {
    await db.beginTransaction()
    try {
      await assert.rejects(escrever('UPDATE partida SET idTime2=? WHERE idPartida=?', [a.idTime, partida.idPartida]), rejeicaoDoGatilho)
    } finally { await db.rollback() }
    igualCampos(await consultar('partida', { idPartida: partida.idPartida }), { idTime1: a.idTime, idTime2: b.idTime })
  })

  await t.test('Exclusão de inscrição usada e de time com atletas bloqueada no SQL e na API', async () => {
    const resposta = await http(409, 'DELETE', `inscricoes/${torneio.idEdicao_torneio}/${b.idTime}`)
    assert.match(resposta.erro, /partidas/)
    await assert.rejects(escrever('DELETE FROM inscricao_equipe WHERE idEdicao_torneio=? AND idTime=?', Object.values(inscricaoB)), erroSql('ER_ROW_IS_REFERENCED_2', 1451))
    await http(409, 'DELETE', `times/${c.idTime}`)
    await assert.rejects(escrever('DELETE FROM time WHERE idTime=?', [c.idTime]), erroSql('ER_ROW_IS_REFERENCED_2', 1451))
    assert.ok(await consultar('inscricao_equipe', inscricaoB))
    assert.ok(await consultar('time', { idTime: c.idTime }))
  })

  await t.test('Matrícula, camisa e e-mail duplicados bloqueados na API e no SQL', async () => {
    const novo = { ...dadosAtleta, nome: `${prefixo} Duplicado` }
    const inserir = 'INSERT INTO atleta (idTime,nome,matricula,numero_camisa,posicao) VALUES (?,?,?,?,?)'
    for (const dados of [{ ...novo, numero_camisa: 23 }, { ...novo, matricula: `TD${sufixo}` }]) {
      const r = await http(409, 'POST', 'atletas', dados)
      assert.match(r.erro, /cadastrada|camisa/)
      await assert.rejects(escrever(inserir, Object.values(dados)), erroSql('ER_DUP_ENTRY', 1062))
    }
    await http(409, 'POST', 'usuarios', { nome: novo.nome, email: emailNovo, senha, perfil: 'Mesario' })
    await assert.rejects(escrever('INSERT INTO usuario (nome,email,senha,perfil) VALUES (?,?,?,?)', [novo.nome, emailNovo, hash, 'Mesario']), erroSql('ER_DUP_ENTRY', 1062))
    assert.equal(await consultar('atleta', { nome: novo.nome }), undefined)
  })

  await t.test('CHECK de camisa e FK de atleta com time inexistente', async () => {
    const dados = { ...dadosAtleta, nome: `${prefixo} Invalido`, matricula: `TI${sufixo}`, numero_camisa: 0 }
    const inserir = 'INSERT INTO atleta (idTime,nome,matricula,numero_camisa,posicao) VALUES (?,?,?,?,?)'
    await http(400, 'POST', 'atletas', dados)
    await assert.rejects(escrever(inserir, Object.values(dados)), erroSql('ER_CHECK_CONSTRAINT_VIOLATED', 3819))
    const semTime = { ...dados, idTime: idAusente, numero_camisa: 17 }
    await http(404, 'POST', 'atletas', semTime)
    await assert.rejects(escrever(inserir, Object.values(semTime)), erroSql('ER_NO_REFERENCED_ROW_2', 1452))
    assert.equal(await consultar('atleta', { nome: dados.nome }), undefined)
  })

  await t.test('ROLLBACK real impede gravação parcial e falhas da API não esgotam conexões', async () => {
    const anterior = await consultar('time', { idTime: a.idTime })
    const nome = `${prefixo} Nome nao confirmado`
    await db.beginTransaction()
    try {
      await escrever('UPDATE time SET nome=? WHERE idTime=?', [nome, a.idTime])
      const [[alterado]] = await db.execute('SELECT nome FROM time WHERE idTime=?', [a.idTime])
      assert.equal(alterado.nome, nome)
      assert.equal((await consultar('time', { idTime: a.idTime })).nome, anterior.nome)
      await assert.rejects(escrever('INSERT INTO atleta (idTime,nome,matricula,numero_camisa,posicao) VALUES (?,?,?,?,?)', [a.idTime, nome, dadosAtleta.matricula, 24, 'Ala']), erroSql('ER_DUP_ENTRY', 1062))
    } finally { await db.rollback() }
    assert.equal((await consultar('time', { idTime: a.idTime })).nome, anterior.nome)
    assert.equal(await consultar('atleta', { nome }), undefined)
    for (let i = 0; i < 7; i++) await http(409, 'PUT', `atletas/${atletaLivre.idAtleta}`, { ...dadosAtleta, idTime: c.idTime, numero_camisa: 24 })
    assert.deepEqual(await consultar('atleta', { idAtleta: atletaLivre.idAtleta }), atletaLivre)
    await http(200, 'GET', 'painel/administrador')
    const [[{ livre }]] = await db.query("SELECT IS_FREE_LOCK(SHA2(CONCAT(DATABASE(), ':copa-ufes:agenda'), 256)) AS livre")
    assert.equal(livre, 1)
    assert.equal(await consultar('partida', { quadra: `${prefixo} Integridade` }), undefined)
  })

  await t.test('Permissões, login inválido, logout e ausência de escrita indevida', async () => {
    const dados = { nome: `${prefixo} Bloqueado`, sigla: siglaLivre(), curso: 'Teste' }
    await http(200, 'GET', 'painel/visitante', undefined, 'visitante')
    await http(401, 'GET', 'painel/administrador', undefined, 'visitante')
    await http(401, 'POST', 'times', dados, 'visitante')
    await http(403, 'POST', 'times', dados, 'mesario')
    await http(403, 'POST', 'usuarios', { nome: dados.nome, email: `bloqueado.${sufixo}@example.test`, senha, perfil: 'Mesario' }, 'comissao')
    await http(403, 'PUT', `partidas/${partida.idPartida}`, { gols_time1: 99 }, 'comissao')
    await http(403, 'PUT', `partidas/${partida.idPartida}`, { quadra: dados.nome }, 'mesario')
    for (const perfil of ['mesario', 'comissao']) {
      await http(200, 'GET', `painel/${perfil}`, undefined, perfil)
      await http(403, 'GET', 'painel/administrador', undefined, perfil)
    }
    await http(401, 'POST', 'login', { email: contas.mesario[1], senha: 'invalida' }, 'visitante')
    await http(200, 'POST', 'sair', undefined, 'mesario')
    await http(401, 'GET', 'painel/mesario', undefined, 'mesario')
    assert.equal(await consultar('time', { nome: dados.nome }), undefined)
    assert.equal(await consultar('usuario', { nome: dados.nome }), undefined)
    igualCampos(await consultar('partida', { idPartida: partida.idPartida }), { gols_time1: 1, quadra: prefixo })
  })

  await t.test('Atleta atualizado continua na API após reiniciar somente o servidor de testes', async () => {
    await pararServidor()
    await iniciarServidor()
    await http(401, 'GET', 'painel/administrador')
    await entrarNosPaineis()
    const { atletas } = await http(200, 'GET', `times/${a.idTime}/atletas`)
    igualCampos(atletas.find((x) => x.idAtleta === atleta.idAtleta), dadosAtleta)
    igualCampos(await consultar('atleta', { idAtleta: atleta.idAtleta }), dadosAtleta)
  })

  const navegador = localizarNavegador()
  await t.test('Navegador mostra o atleta após atualizar a página e entrar novamente', { skip: !navegador }, async () => {
    await verificarElencoNoNavegador(navegador, {
      url: ambiente.url, email: contas.administrador[1], senha, idTime: a.idTime, atleta: dadosAtleta.nome
    })
  })

  await t.test('DELETE pela API nas nove entidades e atleta continua excluído após novo reinício', async () => {
    await excluir('sumula_evento', `sumula/${evento.idSumula_evento}`, { idSumula_evento: evento.idSumula_evento })
    await excluir('partida_arbitro', `escalas/${partida.idPartida}/${arbitro.idArbitro}`, escala)
    await excluir('partida', `partidas/${partida.idPartida}`, { idPartida: partida.idPartida })
    await escrever('DELETE FROM inscricao_atleta WHERE idEdicao_torneio=? AND idTime=? AND idAtleta=?', [...Object.values(inscricaoA), atleta.idAtleta])
    await excluir('atleta', `atletas/${atleta.idAtleta}`, { idAtleta: atleta.idAtleta })
    await pararServidor()
    await iniciarServidor()
    await entrarNosPaineis()
    const { atletas } = await http(200, 'GET', `times/${a.idTime}/atletas`)
    assert.ok(!atletas.some((x) => x.idAtleta === atleta.idAtleta))
    assert.equal(await consultar('atleta', { idAtleta: atleta.idAtleta }), undefined)
    for (const i of [inscricaoA, inscricaoB]) await excluir('inscricao_equipe', `inscricoes/${i.idEdicao_torneio}/${i.idTime}`, i)
    await excluir('time', `times/${a.idTime}`, { idTime: a.idTime })
    await excluir('arbitro', `arbitros/${arbitro.idArbitro}`, { idArbitro: arbitro.idArbitro })
    await excluir('edicao_torneio', `torneios/${torneio.idEdicao_torneio}`, { idEdicao_torneio: torneio.idEdicao_torneio })
    await excluir('usuario', `usuarios/${usuario.idUsuario}`, { idUsuario: usuario.idUsuario })
  })

  t.diagnostic('Os testes preservam no esquema isolado as contas da execução e um exemplo de elenco.')
})
