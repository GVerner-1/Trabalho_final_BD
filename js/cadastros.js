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
  const conexao = await banco.getConnection()
  try {
    await conexao.beginTransaction()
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
    await conexao.rollback()
    throw erro
  } finally {
    conexao.release()
  }
}
