USE `futsal_db`;

-- ============================================================================
-- 1. EVIDÊNCIA DE CARGA (CONTAGEM DE REGISTROS NAS 9 TABELAS - ENTREGA 1)
-- ============================================================================
SELECT 'edicao_torneio' AS tabela, COUNT(*) AS total_registros FROM edicao_torneio
UNION ALL
SELECT 'time', COUNT(*) FROM time
UNION ALL
SELECT 'arbitro', COUNT(*) FROM arbitro
UNION ALL
SELECT 'usuario', COUNT(*) FROM usuario
UNION ALL
SELECT 'inscricao_equipe', COUNT(*) FROM inscricao_equipe
UNION ALL
SELECT 'atleta', COUNT(*) FROM atleta
UNION ALL
SELECT 'partida', COUNT(*) FROM partida
UNION ALL
SELECT 'partida_arbitro', COUNT(*) FROM partida_arbitro
UNION ALL
SELECT 'sumula_evento', COUNT(*) FROM sumula_evento;

-- ============================================================================
-- 2. AUTENTICAÇÃO E CONTROLE DE ACESSO (MÓDULO USUARIO)
-- ============================================================================
SELECT idUsuario, nome, email, senha, perfil, ativo
FROM usuario
WHERE email = 'admin@ufes.br'
  AND ativo = 1;

-- ============================================================================
-- 3. TABELA DE CLASSIFICAÇÃO POR EDIÇÃO E GRUPO (FASE DE GRUPOS)
-- ============================================================================
SELECT
    ie.idEdicao_torneio,
    ie.grupo,
    t.idTime,
    t.sigla,
    t.nome AS equipe,
    COUNT(p.idPartida) AS jogos,
    SUM(
        CASE
            WHEN (p.idTime1 = t.idTime AND p.gols_time1 > p.gols_time2)
              OR (p.idTime2 = t.idTime AND p.gols_time2 > p.gols_time1) THEN 3
            WHEN p.idPartida IS NOT NULL AND p.gols_time1 = p.gols_time2 THEN 1
            ELSE 0
        END
    ) AS pontos,
    SUM(
        CASE
            WHEN (p.idTime1 = t.idTime AND p.gols_time1 > p.gols_time2)
              OR (p.idTime2 = t.idTime AND p.gols_time2 > p.gols_time1) THEN 1
            ELSE 0
        END
    ) AS vitorias,
    SUM(CASE WHEN p.idPartida IS NOT NULL AND p.gols_time1 = p.gols_time2 THEN 1 ELSE 0 END) AS empates,
    SUM(
        CASE
            WHEN (p.idTime1 = t.idTime AND p.gols_time1 < p.gols_time2)
              OR (p.idTime2 = t.idTime AND p.gols_time2 < p.gols_time1) THEN 1
            ELSE 0
        END
    ) AS derrotas,
    COALESCE(SUM(CASE WHEN p.idTime1 = t.idTime THEN p.gols_time1 ELSE p.gols_time2 END), 0) AS gols_pro,
    COALESCE(SUM(CASE WHEN p.idTime1 = t.idTime THEN p.gols_time2 ELSE p.gols_time1 END), 0) AS gols_contra,
    COALESCE(SUM(
        CASE
            WHEN p.idTime1 = t.idTime THEN (p.gols_time1 - p.gols_time2)
            ELSE (p.gols_time2 - p.gols_time1)
        END
    ), 0) AS saldo_gols
FROM inscricao_equipe ie
INNER JOIN time t ON t.idTime = ie.idTime
LEFT JOIN partida p
    ON p.idEdicao_torneio = ie.idEdicao_torneio
   AND p.fase = 'Grupos'
   AND (p.idTime1 = t.idTime OR p.idTime2 = t.idTime)
WHERE ie.idEdicao_torneio = 1
GROUP BY ie.idEdicao_torneio, ie.grupo, t.idTime, t.sigla, t.nome
ORDER BY ie.grupo ASC, pontos DESC, vitorias DESC, saldo_gols DESC, gols_pro DESC;

-- ============================================================================
-- 4. RANKING DE ARTILHARIA POR EDIÇÃO
-- ============================================================================
SELECT
    p.idEdicao_torneio,
    a.idAtleta,
    a.nome AS atleta,
    a.numero_camisa,
    t.sigla AS time_sigla,
    t.nome AS time_nome,
    COUNT(se.idSumula_evento) AS total_gols
FROM sumula_evento se
INNER JOIN partida p ON p.idPartida = se.idPartida
INNER JOIN atleta a ON a.idAtleta = se.idAtleta
INNER JOIN time t ON t.idTime = a.idTime
WHERE se.tipo_evento = 'Gol'
  AND p.idEdicao_torneio = 1
GROUP BY p.idEdicao_torneio, a.idAtleta, a.nome, a.numero_camisa, t.sigla, t.nome
ORDER BY total_gols DESC, a.nome ASC;

-- ============================================================================
-- 5. SÚMULA DETALHADA DE UMA PARTIDA (EVENTOS + ARBITRAGEM)
-- ============================================================================
SELECT
    se.idSumula_evento,
    se.periodo,
    se.minuto_jogo,
    se.tipo_evento,
    t.sigla AS equipe,
    a.numero_camisa,
    a.nome AS atleta,
    se.motivo_ocorrencia,
    se.jogos_suspensao,
    se.status_suspensao
FROM sumula_evento se
INNER JOIN atleta a ON a.idAtleta = se.idAtleta
INNER JOIN time t ON t.idTime = a.idTime
WHERE se.idPartida = 1
ORDER BY FIELD(se.periodo, '1° Tempo', '2° Tempo', 'Prorrogação', 'Pênaltis'), se.minuto_jogo ASC;

SELECT
    pa.idPartida,
    pa.funcao,
    ar.nome AS arbitro,
    ar.cpf
FROM partida_arbitro pa
INNER JOIN arbitro ar ON ar.idArbitro = pa.idArbitro
WHERE pa.idPartida = 1;

-- ============================================================================
-- 6. CONTROLE DISCIPLINAR (ATLETAS COM SUSPENSÃO PENDENTE)
-- ============================================================================
SELECT
    p.idEdicao_torneio,
    t.sigla AS equipe,
    a.nome AS atleta,
    a.matricula,
    se.tipo_evento,
    se.jogos_suspensao,
    se.motivo_ocorrencia,
    p.idPartida AS partida_origem,
    p.data_hora
FROM sumula_evento se
INNER JOIN partida p ON p.idPartida = se.idPartida
INNER JOIN atleta a ON a.idAtleta = se.idAtleta
INNER JOIN time t ON t.idTime = a.idTime
WHERE se.status_suspensao = 'Pendente'
ORDER BY p.idEdicao_torneio, t.sigla, a.nome;