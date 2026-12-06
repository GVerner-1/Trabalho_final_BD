iniciar('administrador', dados => {
  const { TIMES, ATLETAS, EDICOES, PARTIDAS, EVENTOS, ARBITROS, USUARIOS, INSCRICOES, ESCALAS, email, timeDe, siglaDe, confronto } = dados

  const PERFIS = [['Administrador', 'Administrador'], ['Comissao_Organizadora', 'Comissão organizadora'], ['Mesario', 'Mesário']]
  // ---------- opções e rótulos ----------
  const DURACOES = [15, 20, 30, 40].map((d) => [d, `${d} minutos`])
  const CRONOMETROS = [['Continuo', 'Contínuo'], ['Paralisado', 'Com paralisação']]
  const FASES = ['Grupos', 'Oitavas', 'Quartas', 'Semifinal', 'Final', 'Jogo_Extra'].map((f) => [f, f.replace('_', ' ')])
  const GRUPOS = [...new Set(['Grupo A','Grupo B','Unico', ...INSCRICOES.map(i => i.grupo)])].map(g => [g,g === 'Unico' ? 'Grupo único' : g])
  const POSICOES = [['Goleiro', 'Goleiro'], ['Fixo', 'Fixo'], ['Ala', 'Ala'], ['Pivo', 'Pivô']]
  const FUNCOES = [['Arbitro_Principal', 'Árbitro principal'], ['Arbitro_Auxiliar', 'Árbitro auxiliar'], ['Anotador_Cronometrista', 'Anotador e cronometrista']]
  const SIM_NAO = [[1, 'Sim'], [0, 'Não']]

  const rotuloDe = (lista, valor) => lista.find(([v]) => v === valor)?.[1] ?? valor
  const edicaoDe = (id) => EDICOES.find((x) => x.id === id)
  const partidaDe = (id) => PARTIDAS.find((x) => x.id === id)
  const arbitroDe = (id) => ARBITROS.find((x) => x.id === id)
  const rotuloTorneio = (x) => `${x.nome_torneio} ${x.semestre_ano}`
  const rotuloTime = (id) => `${siglaDe(id)} – ${timeDe(id).nome}`
  const rotuloPartida = (p) => `${siglaDe(p.idTime1)} × ${siglaDe(p.idTime2)}, ${p.fase.replace('_', ' ')}, ${fmtDataHora(p.data_hora)}`
  const cpfFormatado = (cpf) => cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  const opcoes = {
    torneios: EDICOES.map((x) => [x.id, rotuloTorneio(x)]),
    times: TIMES.map((t) => [t.id, rotuloTime(t.id)]),
    partidas: PARTIDAS.map((p) => [p.id, rotuloPartida(p)]),
    arbitros: ARBITROS.map((a) => [a.id, a.nome])
  }
  const numero = { tipo: 'number', atributos: 'min="0"' }

  // Compara com os registros existentes, ignorando o que está sendo editado (restrições UNIQUE).
  const repetido = (lista, campo, valor, editado) =>
    lista.some((x) => x !== editado && String(x[campo]).toLowerCase() === String(valor).toLowerCase())

  // ---------- módulos ----------
  const camposUsuario = [
    { nome: 'nome', rotulo: 'Nome', atributos: 'maxlength="100"' },
    { nome: 'email', rotulo: 'E-mail', tipo: 'email', atributos: 'maxlength="100"' },
    { nome: 'perfil', rotulo: 'Perfil', opcoes: PERFIS },
    { nome: 'ativo', rotulo: 'Situação da conta', opcoes: [[1, 'Ativa'], [0, 'Bloqueada']] }
  ]
  const camposPartida = [
    { nome: 'idEdicao_torneio', rotulo: 'Torneio', opcoes: opcoes.torneios },
    { nome: 'fase', rotulo: 'Fase', opcoes: FASES },
    { nome: 'idTime1', rotulo: 'Time 1', opcoes: opcoes.times },
    { nome: 'idTime2', rotulo: 'Time 2', opcoes: opcoes.times },
    { nome: 'data_hora', rotulo: 'Data e hora', tipo: 'datetime-local' },
    { nome: 'quadra', rotulo: 'Quadra', atributos: 'maxlength="100"' },
    { nome: 'gols_time1', rotulo: 'Gols do time 1', ...numero },
    { nome: 'gols_time2', rotulo: 'Gols do time 2', ...numero },
    { nome: 'penaltis_time1', rotulo: 'Pênaltis do time 1', ...numero, obrigatorio: false },
    { nome: 'penaltis_time2', rotulo: 'Pênaltis do time 2', ...numero, obrigatorio: false }
  ]

  const ENTIDADES = {
    usuarios: {
      titulo: 'Usuários', singular: 'usuário', linhas: USUARIOS,
      colunas: [
        ['Nome', (u) => u.nome], ['E-mail', (u) => u.email], ['Perfil', (u) => rotuloDe(PERFIS, u.perfil)],
        ['Situação', (u) => (u.ativo ? chip('Ativa') : chip('Bloqueada', 'vermelho'))]
      ],
      campos: camposUsuario,
      camposNovo: [...camposUsuario.slice(0, 2), { nome: 'senha', rotulo: 'Senha inicial', tipo: 'password', atributos: 'maxlength="72" autocomplete="new-password"' }, ...camposUsuario.slice(2)],
      validar: (u) => (d) => (repetido(USUARIOS, 'email', d.email, u) ? 'Já existe um usuário com este e-mail.' : ''),
      rotulo: (u) => `o usuário ${u.nome}`,
      extras: [
        ['senha', 'Redefinir senha', (u) => formulario(`Redefinir senha de ${u.nome}`, [
          { nome: 'senha', rotulo: 'Nova senha', tipo: 'password', atributos: 'maxlength="72" autocomplete="new-password"' },
          { nome: 'confirmacao', rotulo: 'Confirmar nova senha', tipo: 'password', atributos: 'maxlength="72" autocomplete="new-password"' }
        ], {}, d => gravar('usuarios',u,{senha:d.senha}), (d) => (d.senha !== d.confirmacao ? 'As senhas não conferem.' : ''))],
        ['alternar', 'Bloquear conta', (u) => {
          if (confirm(`${u.ativo ? 'Bloquear' : 'Ativar'} a conta de ${u.nome}?`)) gravar('usuarios',u,{ativo: u.ativo ? 0 : 1}).catch(erro => avisar(erro.message,true))
        }]
      ]
    },
    torneios: {
      titulo: 'Torneios', singular: 'torneio', linhas: EDICOES,
      colunas: [
        ['Torneio', (x) => x.nome_torneio], ['Semestre', (x) => x.semestre_ano], ['Início', (x) => fmtData(x.data_inicio)],
        ['Fim', (x) => fmtData(x.data_fim)], ['Duração', (x) => `${x.duracao_partida} min`], ['Cronômetro', (x) => rotuloDe(CRONOMETROS, x.tipo_cronometro)]
      ],
      campos: [
        { nome: 'nome_torneio', rotulo: 'Nome do torneio', atributos: 'maxlength="100"' },
        { nome: 'semestre_ano', rotulo: 'Semestre/ano (ex.: 2026/2)', atributos: 'maxlength="10"' },
        { nome: 'data_inicio', rotulo: 'Data de início', tipo: 'date' },
        { nome: 'data_fim', rotulo: 'Data de fim', tipo: 'date' },
        { nome: 'duracao_partida', rotulo: 'Duração da partida', opcoes: DURACOES },
        { nome: 'tipo_cronometro', rotulo: 'Cronômetro', opcoes: CRONOMETROS }
      ],
      validar: () => (d) => (d.data_fim < d.data_inicio ? 'A data de fim não pode ser anterior à data de início.' : ''),
      vinculos: (x) => [PARTIDAS.some((p) => p.idEdicao_torneio === x.id) && 'partidas', INSCRICOES.some((i) => i.idEdicao_torneio === x.id) && 'times inscritos'],
      rotulo: (x) => `o torneio ${rotuloTorneio(x)}`
    },
    times: {
      titulo: 'Times', singular: 'time', linhas: TIMES,
      colunas: [
        ['Sigla', (t) => t.sigla], ['Nome', (t) => t.nome], ['Curso', (t) => t.curso],
        ['Atletas', (t) => `${ATLETAS.filter((a) => a.idTime === t.id).length}/15`, 'num']
      ],
      campos: [
        { nome: 'nome', rotulo: 'Nome do time', atributos: 'maxlength="100"' },
        { nome: 'sigla', rotulo: 'Sigla (até 3 letras)', atributos: 'maxlength="3" class="campo-sigla"' },
        { nome: 'curso', rotulo: 'Curso', atributos: 'maxlength="100"' }
      ],
      validar: (t) => (d) => (repetido(TIMES, 'sigla', d.sigla, t) ? 'Essa sigla já está cadastrada.' : ''),
      vinculos: (t) => [
        ATLETAS.some((a) => a.idTime === t.id) && 'atletas', INSCRICOES.some((i) => i.idTime === t.id) && 'inscrições',
        PARTIDAS.some((p) => p.idTime1 === t.id || p.idTime2 === t.id) && 'partidas'
      ],
      rotulo: (t) => `o time ${t.nome}`
    },
    inscricoes: {
      titulo: 'Inscrições', singular: 'inscrição', linhas: INSCRICOES,
      colunas: [
        ['Torneio', (i) => rotuloTorneio(edicaoDe(i.idEdicao_torneio))], ['Time', (i) => rotuloTime(i.idTime)],
        ['Grupo', (i) => rotuloDe(GRUPOS, i.grupo)], ['Classificado', (i) => (i.classificado ? chip('Sim', 'gol') : chip('Não'))]
      ],
      campos: [
        { nome: 'idEdicao_torneio', rotulo: 'Torneio', opcoes: opcoes.torneios },
        { nome: 'idTime', rotulo: 'Time', opcoes: opcoes.times },
        { nome: 'grupo', rotulo: 'Grupo', opcoes: GRUPOS },
        { nome: 'classificado', rotulo: 'Classificado para a 2ª fase', opcoes: SIM_NAO }
      ],
      validar: (i) => (d) => (INSCRICOES.some((x) => x !== i && String(x.idEdicao_torneio) === d.idEdicao_torneio && String(x.idTime) === d.idTime)
        ? 'Este time já está inscrito neste torneio.' : ''),
      rotulo: (i) => `a inscrição de ${siglaDe(i.idTime)}`
    },
    atletas: {
      titulo: 'Atletas', singular: 'atleta', linhas: ATLETAS,
      colunas: [
        ['Time', (a) => siglaDe(a.idTime)], ['Camisa', (a) => a.numero_camisa, 'num'], ['Nome', (a) => a.nome],
        ['Matrícula', (a) => a.matricula], ['Posição', (a) => rotuloDe(POSICOES, a.posicao)]
      ],
      campos: [
        { nome: 'idTime', rotulo: 'Time', opcoes: opcoes.times },
        { nome: 'nome', rotulo: 'Nome do atleta', atributos: 'maxlength="100"' },
        { nome: 'matricula', rotulo: 'Matrícula', atributos: 'maxlength="10"' },
        { nome: 'numero_camisa', rotulo: 'Número da camisa', tipo: 'number', atributos: 'min="1" max="99"' },
        { nome: 'posicao', rotulo: 'Posição', opcoes: POSICOES }
      ],
      validar: (a) => (d) => {
        if (repetido(ATLETAS, 'matricula', d.matricula, a)) return 'Essa matrícula já está cadastrada.'
        const colegas = ATLETAS.filter((x) => x !== a && String(x.idTime) === d.idTime)
        if (colegas.length >= 15) return 'O time já tem 15 atletas.'
        if (colegas.some((x) => String(x.numero_camisa) === d.numero_camisa)) return 'Essa camisa já pertence a outro atleta do time.'
        return ''
      },
      vinculos: (a) => [EVENTOS.some((v) => v.idAtleta === a.idAtleta) && 'eventos de súmula'],
      rotulo: (a) => `o atleta ${a.nome}`
    },
    partidas: {
      titulo: 'Partidas', singular: 'partida', linhas: PARTIDAS,
      preparar: prepararTimesDaPartida(INSCRICOES),
      colunas: [
        ['Data e hora', (p) => fmtDataHora(p.data_hora)], ['Torneio', (p) => rotuloTorneio(edicaoDe(p.idEdicao_torneio))],
        ['Fase', (p) => p.fase.replace('_', ' ')], ['Confronto', confronto, 'confronto'], ['Quadra', (p) => p.quadra]
      ],
      campos: camposPartida,
      validar: () => (d) => {
        if (d.idTime1 === d.idTime2) return 'Um time não pode jogar contra si mesmo.'
        const [a, b] = [d.penaltis_time1, d.penaltis_time2]
        if ((a === '') !== (b === '')) return 'Informe os pênaltis dos dois times ou deixe os dois em branco.'
        if (a !== '' && a === b) return 'A disputa de pênaltis não pode terminar empatada.'
        return ''
      },
      vinculos: (p) => [EVENTOS.some((v) => v.idPartida === p.id) && 'eventos de súmula', ESCALAS.some((s) => s.idPartida === p.id) && 'escalas de arbitragem'],
      rotulo: (p) => `a partida ${confronto(p)}`
    },
    arbitros: {
      titulo: 'Árbitros', singular: 'árbitro', linhas: ARBITROS,
      colunas: [['Nome', (a) => a.nome], ['CPF', (a) => cpfFormatado(a.cpf)], ['Telefone', (a) => a.telefone]],
      campos: [
        { nome: 'nome', rotulo: 'Nome do árbitro', atributos: 'maxlength="100"' },
        { nome: 'cpf', rotulo: 'CPF (11 números)', atributos: 'maxlength="11" pattern="[0-9]{11}" inputmode="numeric"' },
        { nome: 'telefone', rotulo: 'Telefone', atributos: 'maxlength="20"' }
      ],
      validar: (a) => (d) => (repetido(ARBITROS, 'cpf', d.cpf, a) ? 'Já existe um árbitro com este CPF.' : ''),
      vinculos: (a) => [ESCALAS.some((s) => s.idArbitro === a.id) && 'escalas de arbitragem'],
      rotulo: (a) => `o árbitro ${a.nome}`
    },
    escalas: {
      titulo: 'Arbitragem', singular: 'escala', linhas: ESCALAS,
      colunas: [
        ['Partida', (s) => rotuloPartida(partidaDe(s.idPartida))], ['Árbitro', (s) => arbitroDe(s.idArbitro).nome], ['Função', (s) => rotuloDe(FUNCOES, s.funcao)]
      ],
      campos: [
        { nome: 'idPartida', rotulo: 'Partida', opcoes: opcoes.partidas },
        { nome: 'idArbitro', rotulo: 'Árbitro', opcoes: opcoes.arbitros },
        { nome: 'funcao', rotulo: 'Função', opcoes: FUNCOES }
      ],
      validar: (s) => (d) => {
        const outras = ESCALAS.filter((x) => x !== s && String(x.idPartida) === d.idPartida)
        if (outras.some((x) => String(x.idArbitro) === d.idArbitro)) return 'Este árbitro já está escalado nesta partida.'
        if (d.funcao === 'Arbitro_Principal' && outras.some((x) => x.funcao === 'Arbitro_Principal')) return 'Esta partida já tem árbitro principal.'
        return ''
      },
      rotulo: (s) => `a escala de ${arbitroDe(s.idArbitro).nome}`
    }
  }

  // ---------- montagem das abas ----------
  function remover(chave,e, linha) {
    const bloqueios = (e.vinculos?.(linha) ?? []).filter(Boolean)
    if (bloqueios.length) return avisar(`Exclusão bloqueada: há registros vinculados (${bloqueios.join(', ')}).`, true)
    excluir(e.rotulo(linha),chave,linha)
  }

  const normalizarBusca = (texto) => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

  const chaveFiltros = `copa-ufes:administrador:${email}:apos-alteracao`
  const camposFiltro = []
  let filtrosAnteriores = {}
  try {
    const estado = sessionStorage.getItem(chaveFiltros)
    sessionStorage.removeItem(chaveFiltros)
    filtrosAnteriores = JSON.parse(estado) ?? {}
  } catch { /* Os filtros começam vazios se o armazenamento estiver indisponível. */ }

  document.addEventListener('alteracao-concluida', () => {
    const estado = Object.fromEntries(camposFiltro.map((campo) => [campo.id, campo.value]))
    try {
      sessionStorage.setItem(chaveFiltros, JSON.stringify(estado))
    } catch { /* O recarregamento continua mesmo sem o armazenamento. */ }
  })

  function configurarFiltro(campo, evento, atualizar) {
    campo.value = filtrosAnteriores[campo.id] ?? ''
    if (campo.selectedIndex === -1) campo.value = ''
    camposFiltro.push(campo)
    campo.addEventListener(evento, atualizar)
  }

  function montarPainel(chave, e, destino) {
    destino.insertAdjacentHTML('beforeend', `
        <div class="painel" id="painel-${chave}">
          <div class="painel-topo">
            <h3>${e.titulo}</h3>
            <div class="barra">
              <label class="busca-tabela">Pesquisar <input type="search" id="busca-${chave}" autocomplete="off" aria-controls="tb-${chave}"></label>
              <button type="button" class="principal" id="${chave}-novo">Cadastrar ${e.singular}</button>
              ${(e.extras ?? []).map(([id, rotulo]) => `<button type="button" id="${chave}-${id}" disabled>${rotulo}</button>`).join('')}
              <button type="button" id="${chave}-editar" disabled>Editar</button>
              <button type="button" class="perigo" id="${chave}-excluir" disabled>Excluir</button>
            </div>
          </div>
          <table id="tb-${chave}"></table>
        </div>`)
    const busca = $(`#busca-${chave}`)
    let linhasFiltradas = e.linhas
    function renderizar() {
      const termo = normalizarBusca(busca.value.trim())
      const linhas = termo ? linhasFiltradas.filter((linha) => {
        const textos = e.colunas.map(([, valor]) => {
          const celula = valor(linha)
          return celula?.texto ?? celula
        })
        return normalizarBusca(textos.join(' ')).includes(termo)
      }) : linhasFiltradas
      tabela(`#tb-${chave}`, e.colunas, linhas)
    }
    configurarFiltro(busca, 'input', renderizar)
    renderizar()
    $(`#${chave}-novo`).addEventListener('click', () => formulario(`Cadastrar ${e.singular}`, e.camposNovo ?? e.campos, {}, d => gravar(chave,null,d), e.validar?.(), e.preparar))
    ligarBotoes(`#tb-${chave}`, [
      ...(e.extras ?? []).map(([id, , acao]) => [`#${chave}-${id}`, acao]),
      [`#${chave}-editar`, (linha) => formulario(`Editar ${e.singular}`, e.campos, linha, d => gravar(chave,linha,d), e.validar?.(linha), e.preparar)],
      [`#${chave}-excluir`, (linha) => remover(chave,e, linha)]
    ])
    return (linhas) => {
      linhasFiltradas = linhas
      renderizar()
    }
  }

  const { escalas, ...modulos } = ENTIDADES
  const atualizarTabelas = {}
  const opcoesFiltro = (opcoes, rotulo) => `<option value="">${rotulo}</option>`
    + opcoes.map(([valor, nome]) => `<option value="${esc(valor)}">${esc(nome)}</option>`).join('')
  for (const [chave, e] of Object.entries(modulos)) {
    $('#menu').insertAdjacentHTML('beforeend', `<button type="button" role="tab" data-aba="${chave}">${e.titulo}</button>`)
    $('#secoes').insertAdjacentHTML('beforeend', `<section id="aba-${chave}" class="aba" role="tabpanel" hidden></section>`)
    const secao = $(`#aba-${chave}`)
    if (chave === 'partidas') {
      secao.innerHTML = `<div class="filtro">
        <div class="alternar" role="group" aria-label="Consultas de partidas">
          <button type="button" id="ver-partidas" aria-controls="painel-partidas">Partidas</button>
          <button type="button" id="ver-arbitragem" aria-controls="painel-escalas">Arbitragem</button>
        </div>
      </div>
      <div class="filtro filtro-partidas-admin">
        <label>Torneio <select id="filtro-torneio" autocomplete="off">${opcoesFiltro(opcoes.torneios, 'Todos os torneios')}</select></label>
        <label>Fase <select id="filtro-fase" autocomplete="off">${opcoesFiltro(FASES, 'Todas as fases')}</select></label>
      </div>`
    }
    atualizarTabelas[chave] = montarPainel(chave, e, secao)
  }

  atualizarTabelas.escalas = montarPainel('escalas', escalas, $('#aba-partidas'))

  function filtrarPartidasEArbitragem() {
    const torneio = $('#filtro-torneio').value
    const fase = $('#filtro-fase').value
    const partidas = PARTIDAS.filter((p) => (!torneio || String(p.idEdicao_torneio) === torneio)
      && (!fase || p.fase === fase))
    const ids = new Set(partidas.map((p) => p.id))
    atualizarTabelas.partidas(partidas)
    atualizarTabelas.escalas(ESCALAS.filter((s) => ids.has(s.idPartida)))
  }
  configurarFiltro($('#filtro-torneio'), 'change', filtrarPartidasEArbitragem)
  configurarFiltro($('#filtro-fase'), 'change', filtrarPartidasEArbitragem)
  filtrarPartidasEArbitragem()

  function mostrarArbitragem(ativa) {
    $('#painel-partidas').hidden = ativa
    $('#painel-escalas').hidden = !ativa
    $('#ver-partidas').setAttribute('aria-pressed', String(!ativa))
    $('#ver-arbitragem').setAttribute('aria-pressed', String(ativa))
  }
  function selecionarArbitragem(ativa) {
    const url = new URL(location.href)
    if (ativa) url.searchParams.set('arbitragem', '1')
    else url.searchParams.delete('arbitragem')
    history.replaceState(null, '', url)
    mostrarArbitragem(ativa)
  }
  $('#ver-partidas').addEventListener('click', () => selecionarArbitragem(false))
  $('#ver-arbitragem').addEventListener('click', () => selecionarArbitragem(true))
  if (location.hash === '#escalas') {
    history.replaceState(null, '', '#partidas')
    selecionarArbitragem(true)
  } else {
    mostrarArbitragem(new URL(location.href).searchParams.get('arbitragem') === '1')
  }

  // O botão de bloqueio vira "Ativar conta" quando a conta selecionada está bloqueada.
  const tabelaUsuarios = $('#tb-usuarios')
  const aoMudarSelecao = tabelaUsuarios.aoMudarSelecao
  tabelaUsuarios.aoMudarSelecao = () => {
    aoMudarSelecao()
    $('#usuarios-alternar').textContent = tabelaUsuarios.selecionada?.ativo === 0 ? 'Ativar conta' : 'Bloquear conta'
  }

  abas()
})
