import os
import random
from datetime import date, datetime, timedelta
from hashlib import scrypt, sha256

random.seed(42)

NOMES = [
    "Gabriel", "Arthur", "Gustavo", "Francisco", "Danilo", "Içãn", "João", "Daniel",
    "Thiago", "Leonardo", "Guilherme", "Arthur", "Enzo", "Vinicius", "Caio", "Igor",
    "Mariana", "Camila", "Juliana", "Fernanda", "Beatriz", "Larissa", "Amanda", "Carolina"
]
SOBRENOMES = [
    "Silva", "Santos", "Oliveira", "Souza", "Rodrigues", "Ferreira", "Alves", "Pereira",
    "Lima", "Gomes", "Costa", "Ribeiro", "Martins", "Carvalho", "Almeida", "Lopes"
]
CURSOS = [
    "Ciência da Computação", "Sistemas de Informação", "Engenharia Florestal",
    "Engenharia Química", "Engenharia de Alimentos", "Agronomia", "Medicina Veterinária",
    "Zootecnia", "Nutrição", "Farmácia", "Geologia", "Física", "Matemática", "Química"
]
QUADRAS = [
    "Quadra UFES - Alegre",
    "Quadra Coberta CCENS",
    "Ginásio Municipal de Alegre",
    "Quadra Poliesportiva Campus II"
]


def nome_aleatorio():
    return f"{random.choice(NOMES)} {random.choice(SOBRENOMES)} {random.choice(SOBRENOMES)}"


def validar_equipes_partida(id_edicao, time1, time2, inscritos):
    if time1 == time2 or time1 not in inscritos or time2 not in inscritos:
        raise ValueError(f"Partida inválida na edição {id_edicao}: times {time1} e {time2}.")


def adicionar_copa_ufes(linhas, atletas_por_time, id_edicao, id_real, primeiro_atleta, primeira_partida):
    def inserir(tabela, colunas, registros):
        campos = ", ".join(f"`{coluna}`" for coluna in colunas.split())
        linhas.append(f"INSERT INTO `{tabela}` ({campos}) VALUES")
        linhas.append(",\n".join(f"  ({registro})" for registro in registros) + ";\n")

    linhas.append("-- Copa Ufes 2026: edição completa de demonstração")
    inserir("edicao_torneio", "nome_torneio semestre_ano data_inicio data_fim duracao_partida tipo_cronometro", [
        "'Copa Ufes', '2026/2', '2026-11-16', '2026-11-29', 30, 'Continuo'"
    ])
    inserir("time", "nome sigla curso", ["'Real System', 'RSY', 'Sistemas de Informação'"])
    real = [
        ("Davi Monteiro", "Goleiro"), ("Lucas Almeida", "Fixo"), ("Rafael Costa", "Ala"),
        ("Bruno Martins", "Ala"), ("Felipe Rocha", "Pivo")
    ]
    inserir("atleta", "idTime nome matricula numero_camisa posicao", [
        f"{id_real}, '{nome}', 'RS2026{i:04d}', {i}, '{posicao}'"
        for i, (nome, posicao) in enumerate(real, start=1)
    ])
    elencos = {**atletas_por_time, id_real: list(range(primeiro_atleta, primeiro_atleta + len(real)))}
    times = [id_real, *range(1, 32)]
    inscritos = set(times)
    grupos = [times[i:i + 4] for i in range(0, len(times), 4)]
    inserir("inscricao_equipe", "idEdicao_torneio idTime grupo classificado", [
        f"{id_edicao}, {time}, 'Grupo {letra}', {int(posicao < 2)}"
        for letra, grupo in zip("ABCDEFGH", grupos)
        for posicao, time in enumerate(grupo)
    ])
    inserir("inscricao_atleta", "idEdicao_torneio idTime idAtleta", [
        f"{id_edicao}, {time}, {atleta}" for time in times for atleta in elencos[time]
    ])

    jogos_grupos = []
    for rodada in [[(0, 3), (1, 2)], [(0, 2), (1, 3)], [(0, 1), (2, 3)]]:
        jogos_grupos.extend((grupo[a], grupo[b]) for grupo in grupos for a, b in rodada)

    partidas, escalas, eventos = [], [], []
    sorteio = random.Random(2026)

    def registrar_partida(fase, inicio, mandante, visitante, gols, penaltis=(None, None)):
        validar_equipes_partida(id_edicao, mandante, visitante, inscritos)
        indice = len(partidas)
        id_partida = primeira_partida + indice
        quadra = QUADRAS[indice % len(QUADRAS)]
        p1, p2 = ("NULL" if p is None else str(p) for p in penaltis)
        partidas.append(
            f"{id_edicao}, {mandante}, {visitante}, '{inicio}', '{quadra}', "
            f"'{fase}', {gols[0]}, {gols[1]}, {p1}, {p2}"
        )
        for j, funcao in enumerate(("Arbitro_Principal", "Arbitro_Auxiliar", "Anotador_Cronometrista")):
            escalas.append(f"{id_partida}, {(indice * 3 + j) % 12 + 1}, '{funcao}'")
        for time, total in zip((mandante, visitante), gols):
            for _ in range(total):
                atleta = sorteio.choice(elencos[time][1:])
                periodo = sorteio.choice(("1° Tempo", "2° Tempo"))
                minuto = sorteio.randint(1, 15)
                eventos.append(f"{id_partida}, {atleta}, 'Gol', '{periodo}', {minuto}, NULL, 0, 'Nao_aplicavel'")

    inicio_grupos = datetime(2026, 11, 16, 9)
    for indice, (mandante, visitante) in enumerate(jogos_grupos):
        dia, horario = divmod(indice, 8)
        registrar_partida("Grupos", inicio_grupos + timedelta(days=dia, hours=horario),
                          mandante, visitante, (sorteio.randint(2, 4), sorteio.randint(0, 1)))

    a, b, c, d, e, f, g, h = grupos
    confrontos = [(a[0], b[1]), (c[0], d[1]), (e[0], f[1]), (g[0], h[1]),
                  (b[0], a[1]), (d[0], c[1]), (f[0], e[1]), (h[0], g[1])]
    for fase, dia in [("Oitavas", 23), ("Quartas", 25), ("Semifinal", 27), ("Final", 29)]:
        vencedores = []
        for indice, (mandante, visitante) in enumerate(confrontos):
            vencedor = id_real if id_real in (mandante, visitante) else sorteio.choice((mandante, visitante))
            penaltis = (None, None)
            if fase == "Oitavas" and indice in (2, 6):
                gols = (2, 2)
                penaltis = (4, 3) if vencedor == mandante else (3, 4)
            else:
                gols = (3, 1) if vencedor == mandante else (1, 3)
            inicio = datetime(2026, 11, dia, 9) + timedelta(hours=indice)
            registrar_partida(fase, inicio, mandante, visitante, gols, penaltis)
            vencedores.append(vencedor)
        confrontos = list(zip(vencedores[::2], vencedores[1::2]))

    inserir("partida", "idEdicao_torneio idTime1 idTime2 data_hora quadra fase gols_time1 gols_time2 penaltis_time1 penaltis_time2", partidas)
    inserir("partida_arbitro", "idPartida idArbitro funcao", escalas)
    inserir("sumula_evento", "idPartida idAtleta tipo_evento periodo minuto_jogo motivo_ocorrencia jogos_suspensao status_suspensao", eventos)


linhas = [
    "USE `futsal_db`;",
    ""
]

#EDIÇÃO DO TORNEIO
QTD_EDICOES = 110
edicoes_info = {}
linhas.append(
    "INSERT INTO `edicao_torneio` "
    "(`nome_torneio`, `semestre_ano`, `data_inicio`, `data_fim`, `duracao_partida`, `tipo_cronometro`) VALUES"
)
vals = []
for i in range(1, QTD_EDICOES + 1):
    ano = 2015 + (i % 12)
    sem = 1 if i % 2 == 1 else 2
    inicio = date(ano, 3 if sem == 1 else 8, 1) + timedelta(days=(i % 20))
    fim = inicio + timedelta(days=random.randint(15, 45))
    duracao = random.choice([15, 20, 30, 40])
    cronometro = random.choice(["Continuo", "Paralisado"])
    edicoes_info[i] = {"inicio": inicio, "fim": fim, "duracao": duracao}
    vals.append(
        f"  ('Copa Universitária de Futsal Edição {i}', '{ano}/{sem}', "
        f"'{inicio}', '{fim}', {duracao}, '{cronometro}')"
    )
linhas.append(",\n".join(vals) + ";\n")

#TIME
QTD_TIMES = 120
linhas.append("INSERT INTO `time` (`nome`, `sigla`, `curso`) VALUES")
vals = []
for i in range(1, QTD_TIMES + 1):
    curso = CURSOS[i % len(CURSOS)]
    sigla = f"T{i:02d}" if i < 100 else f"A{i - 99:02d}"
    vals.append(f"  ('{curso} {i} Clube', '{sigla}', '{curso}')")
linhas.append(",\n".join(vals) + ";\n")

#ÁRBITRO
QTD_ARBITROS = 110
linhas.append("INSERT INTO `arbitro` (`nome`, `cpf`, `telefone`) VALUES")
vals = []
for i in range(1, QTD_ARBITROS + 1):
    cpf = f"{10000000000 + i}"
    tel = f"(28) 99{random.randint(100, 999)}-{random.randint(1000, 9999)}"
    vals.append(f"  ('{nome_aleatorio()}', '{cpf}', '{tel}')")
linhas.append(",\n".join(vals) + ";\n")

#USUARIO
QTD_USUARIOS = 110
linhas.append("INSERT INTO `usuario` (`nome`, `email`, `senha`, `perfil`, `ativo`) VALUES")
vals = []
perfis = ["Administrador", "Mesario", "Comissao_Organizadora"]
for i in range(1, QTD_USUARIOS + 1):
    perfil = perfis[i % len(perfis)]
    ativo = 1 if i % 10 != 0 else 0
    vals.append(
        f"  ('{nome_aleatorio()}', 'usuario{i:03d}@ufes.br', "
        f"'$2b$12$hashSimuladoUsuario{i:03d}Seguranca', '{perfil}', {ativo})"
    )

for login, nome, perfil in [
    ("admin", "Administrador", "Administrador"),
    ("mesario", "Mesário", "Mesario"),
    ("comissao", "Comissão organizadora", "Comissao_Organizadora")
]:
    # As contas são públicas na simulação. Sais distintos e estáveis tornam a carga reproduzível.
    sal = sha256(f"copa-ufes-demonstracao:{login}".encode()).hexdigest()[:32]
    hash_senha = scrypt(f"{login}1234".encode(), salt=sal.encode(), n=16384, r=8, p=1, dklen=64).hex()
    vals.append(f"  ('{nome}', '{login}@ufes.br', 'scrypt:{sal}:{hash_senha}', '{perfil}', 1)")
linhas.append(",\n".join(vals) + ";\n")

#INSCRIÇÕES DE EQUIPE
linhas.append("INSERT INTO `inscricao_equipe` (`idEdicao_torneio`, `idTime`, `grupo`, `classificado`) VALUES")
inscricoes_por_edicao = {}
vals = []
for ed_id in range(1, QTD_EDICOES + 1):
    equipas_sorteadas = random.sample(range(1, QTD_TIMES + 1), 6)
    grupo_a = equipas_sorteadas[:3]
    grupo_b = equipas_sorteadas[3:]
    inscricoes_por_edicao[ed_id] = {
        "Grupo A": grupo_a,
        "Grupo B": grupo_b,
        "classificados": grupo_a[:2] + grupo_b[:2]
    }
    for idx, tm_id in enumerate(grupo_a):
        classificado = 1 if idx < 2 else 0
        vals.append(f"  ({ed_id}, {tm_id}, 'Grupo A', {classificado})")
    for idx, tm_id in enumerate(grupo_b):
        classificado = 1 if idx < 2 else 0
        vals.append(f"  ({ed_id}, {tm_id}, 'Grupo B', {classificado})")
linhas.append(",\n".join(vals) + ";\n")

#ATLETA
linhas.append("INSERT INTO `atleta` (`idTime`, `nome`, `matricula`, `numero_camisa`, `posicao`) VALUES")
atletas_por_time = {}
vals = []
posicoes = ["Goleiro", "Fixo", "Ala", "Pivo", "Ala"]
seq_atleta = 1
for tm_id in range(1, QTD_TIMES + 1):
    atletas_por_time[tm_id] = []
    camisas = random.sample(range(1, 21), 5)
    for idx in range(5):
        matricula = f"2026{seq_atleta:05d}"
        vals.append(f"  ({tm_id}, '{nome_aleatorio()}', '{matricula}', {camisas[idx]}, '{posicoes[idx]}')")
        atletas_por_time[tm_id].append(seq_atleta)
        seq_atleta += 1
linhas.append(",\n".join(vals) + ";\n")

# INSCRIÇÕES DE ATLETAS
linhas.append("INSERT INTO `inscricao_atleta` (`idEdicao_torneio`, `idTime`, `idAtleta`) VALUES")
vals = []
for ed_id, inscricoes in inscricoes_por_edicao.items():
    for grupo in ("Grupo A", "Grupo B"):
        for tm_id in inscricoes[grupo]:
            vals.extend(f"  ({ed_id}, {tm_id}, {at_id})" for at_id in atletas_por_time[tm_id])
linhas.append(",\n".join(vals) + ";\n")

#PARTIDA E SÚMULA DE EVENTOS
QTD_PARTIDAS = 250
vals_partidas = []
vals_eventos = []
fases = ["Grupos", "Oitavas", "Quartas", "Semifinal", "Final", "Jogo_Extra"]

for p_id in range(1, QTD_PARTIDAS + 1):
    ed_id = ((p_id - 1) % QTD_EDICOES) + 1
    ed_dados = edicoes_info[ed_id]
    ed_equipas = inscricoes_por_edicao[ed_id]
    fase = fases[p_id % len(fases)]

    if fase == "Grupos":
        grupo_escolhido = random.choice(["Grupo A", "Grupo B"])
        t1, t2 = random.sample(ed_equipas[grupo_escolhido], 2)
    else:
        t1, t2 = random.sample(ed_equipas["classificados"], 2)
    validar_equipes_partida(ed_id, t1, t2, ed_equipas["Grupo A"] + ed_equipas["Grupo B"])

    dias_intervalo = (ed_dados["fim"] - ed_dados["inicio"]).days
    dia_partida = ed_dados["inicio"] + timedelta(days=random.randint(0, dias_intervalo))
    dt = datetime(
        dia_partida.year,
        dia_partida.month,
        dia_partida.day,
        random.choice([18, 19, 20, 21]),
        random.choice([0, 30])
    )
    quadra = random.choice(QUADRAS)
    g1 = random.randint(0, 4)
    g2 = random.randint(0, 4)

    if fase != "Grupos" and g1 == g2:
        p1, p2 = random.choice([(3, 2), (4, 3), (5, 4), (2, 3), (3, 4)])
        pen1, pen2 = str(p1), str(p2)
    else:
        pen1, pen2 = "NULL", "NULL"

    vals_partidas.append(
        f"  ({ed_id}, {t1}, {t2}, '{dt.strftime('%Y-%m-%d %H:%M:%S')}', "
        f"'{quadra}', '{fase}', {g1}, {g2}, {pen1}, {pen2})"
    )

    #Eventos da partida
    eventos_partida = []
    duracao = ed_dados["duracao"]

    for _ in range(g1):
        at_id = random.choice(atletas_por_time[t1])
        periodo = random.choice(["1° Tempo", "2° Tempo"])
        minuto = random.randint(1, duracao)
        eventos_partida.append(
            (periodo, minuto, at_id, "Gol", "'Gol validado pela arbitragem'", 0, "Nao_aplicavel")
        )

    for _ in range(g2):
        at_id = random.choice(atletas_por_time[t2])
        periodo = random.choice(["1° Tempo", "2° Tempo"])
        minuto = random.randint(1, duracao)
        eventos_partida.append(
            (periodo, minuto, at_id, "Gol", "'Gol validado pela arbitragem'", 0, "Nao_aplicavel")
        )

    atletas_em_campo = atletas_por_time[t1] + atletas_por_time[t2]
    for _ in range(random.randint(1, 3)):
        at_id = random.choice(atletas_em_campo)
        tipo = random.choices(["Cartao_Amarelo", "Cartao_Vermelho", "Falta"], weights=[50, 15, 35])[0]
        periodo = random.choice(["1° Tempo", "2° Tempo"])
        minuto = random.randint(1, duracao)

        if tipo == "Falta":
            motivo = "'Falta tática cometida na quadra de defesa'"
            jogos_susp = 0
            status_susp = "Nao_aplicavel"
        elif tipo == "Cartao_Amarelo":
            motivo = "'Reclamação ou entrada faltosa'"
            jogos_susp = random.choice([0, 0, 1])
            status_susp = random.choice(["Pendente", "Cumprida"]) if jogos_susp > 0 else "Nao_aplicavel"
        else:
            motivo = "'Jogo brusco grave ou atitude antidesportiva'"
            jogos_susp = random.choice([1, 2])
            status_susp = random.choice(["Pendente", "Cumprida"])

        eventos_partida.append((periodo, minuto, at_id, tipo, motivo, jogos_susp, status_susp))

    eventos_partida.sort(key=lambda ev: (0 if ev[0] == "1° Tempo" else 1, ev[1]))
    for periodo, minuto, at_id, tipo, motivo, jogos_susp, status_susp in eventos_partida:
        vals_eventos.append(
            f"  ({p_id}, {at_id}, '{tipo}', '{periodo}', {minuto}, "
            f"{motivo}, {jogos_susp}, '{status_susp}')"
        )

linhas.append(
    "INSERT INTO `partida` "
    "(`idEdicao_torneio`, `idTime1`, `idTime2`, `data_hora`, `quadra`, `fase`, "
    "`gols_time1`, `gols_time2`, `penaltis_time1`, `penaltis_time2`) VALUES"
)
linhas.append(",\n".join(vals_partidas) + ";\n")

#ESCALA DE ARBITRAGEM
linhas.append("INSERT INTO `partida_arbitro` (`idPartida`, `idArbitro`, `funcao`) VALUES")
pares_arb = set()
vals = []

for p_id in range(1, QTD_PARTIDAS + 1):
    arb_id = random.randint(1, QTD_ARBITROS)
    pares_arb.add((p_id, arb_id))
    vals.append(f"  ({p_id}, {arb_id}, 'Arbitro_Principal')")

while len(pares_arb) < 350:
    p_id = random.randint(1, QTD_PARTIDAS)
    arb_id = random.randint(1, QTD_ARBITROS)
    if (p_id, arb_id) not in pares_arb:
        pares_arb.add((p_id, arb_id))
        funcao = random.choice(["Arbitro_Auxiliar", "Anotador_Cronometrista"])
        vals.append(f"  ({p_id}, {arb_id}, '{funcao}')")
linhas.append(",\n".join(vals) + ";\n")

#SÚMULA DE EVENTOS
linhas.append(
    "INSERT INTO `sumula_evento` "
    "(`idPartida`, `idAtleta`, `tipo_evento`, `periodo`, `minuto_jogo`, "
    "`motivo_ocorrencia`, `jogos_suspensao`, `status_suspensao`) VALUES"
)
linhas.append(",\n".join(vals_eventos) + ";\n")

adicionar_copa_ufes(linhas, atletas_por_time, QTD_EDICOES + 1, QTD_TIMES + 1, seq_atleta, QTD_PARTIDAS + 1)

caminho_saida = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dml_futsal.sql")
with open(caminho_saida, "w", encoding="utf-8") as arquivo:
    arquivo.write("\n".join(linhas))

print(f"Ficheiro '{caminho_saida}' gerado com sucesso ({len(vals_eventos)} eventos de súmula)!")
