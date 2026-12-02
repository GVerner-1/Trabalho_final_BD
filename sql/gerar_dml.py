import os
import random
from datetime import date, datetime, timedelta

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
    vals.append(f"  ('Atlética {curso} {i}', '{sigla}', '{curso}')")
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

caminho_saida = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dml_futsal.sql")
with open(caminho_saida, "w", encoding="utf-8") as arquivo:
    arquivo.write("\n".join(linhas))

print(f"Ficheiro '{caminho_saida}' gerado com sucesso ({len(vals_eventos)} eventos de súmula)!")