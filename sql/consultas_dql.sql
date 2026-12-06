-- Selecione no cliente MySQL o esquema que deseja auditar.

-- ============================================================================
-- 1. EVIDÊNCIA DE CARGA (CONTAGEM DE REGISTROS NAS 10 TABELAS)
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
SELECT 'inscricao_atleta', COUNT(*) FROM inscricao_atleta
UNION ALL
SELECT 'partida', COUNT(*) FROM partida
UNION ALL
SELECT 'partida_arbitro', COUNT(*) FROM partida_arbitro
UNION ALL
SELECT 'sumula_evento', COUNT(*) FROM sumula_evento;

-- ============================================================================
-- 2. AUTENTICAÇÃO E CONTROLE DE ACESSO (MÓDULO USUARIO)
-- ============================================================================
SELECT idUsuario, nome, email, perfil, ativo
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
-- A equipe exibida é a do cadastro atual do atleta, não uma atribuição histórica.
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

-- 7. PARTIDAS COM PELO MENOS UMA EQUIPE NÃO INSCRITA NA EDIÇÃO
SELECT p.idPartida, p.idEdicao_torneio, p.idTime1, p.idTime2,
       i1.idTime IS NULL AS falta_time1, i2.idTime IS NULL AS falta_time2
FROM partida p
LEFT JOIN inscricao_equipe i1 ON i1.idEdicao_torneio = p.idEdicao_torneio AND i1.idTime = p.idTime1
LEFT JOIN inscricao_equipe i2 ON i2.idEdicao_torneio = p.idEdicao_torneio AND i2.idTime = p.idTime2
WHERE i1.idTime IS NULL OR i2.idTime IS NULL
ORDER BY p.idPartida;

-- 8. PARTIDAS COM A MESMA EQUIPE DOS DOIS LADOS
SELECT idPartida, idEdicao_torneio, idTime1, idTime2
FROM partida
WHERE idTime1 = idTime2
ORDER BY idPartida;

-- 9. ATLETAS INSCRITOS EM MAIS DE UMA EQUIPE NA MESMA EDIÇÃO
SELECT idEdicao_torneio, idAtleta, COUNT(*) AS total_equipes,
       GROUP_CONCAT(idTime ORDER BY idTime SEPARATOR ', ') AS ids_equipes
FROM inscricao_atleta
GROUP BY idEdicao_torneio, idAtleta
HAVING COUNT(*) > 1
ORDER BY idEdicao_torneio, idAtleta;

-- 10. EVENTOS SEM INSCRIÇÃO HISTÓRICA EM NENHUMA DAS EQUIPES DA PARTIDA
SELECT s.idSumula_evento, p.idPartida, p.idEdicao_torneio, s.idAtleta, s.tipo_evento, p.idTime1, p.idTime2
FROM sumula_evento s
JOIN partida p ON p.idPartida = s.idPartida
WHERE NOT EXISTS (
    SELECT 1 FROM inscricao_atleta i
    WHERE i.idAtleta = s.idAtleta AND i.idEdicao_torneio = p.idEdicao_torneio
      AND i.idTime IN (p.idTime1, p.idTime2)
)
ORDER BY p.idPartida, s.idSumula_evento;

-- 11. PLACAR E GOLS DA SÚMULA, INCLUINDO PRORROGAÇÃO E EXCLUINDO A DISPUTA DE PÊNALTIS
-- Só atribui um gol ao Time 1 ou 2 quando existe inscrição histórica em exatamente um dos lados.
WITH gols AS (
    SELECT p.idPartida, COUNT(*) AS total,
           SUM(i1.idAtleta IS NOT NULL AND i2.idAtleta IS NULL) AS time1,
           SUM(i2.idAtleta IS NOT NULL AND i1.idAtleta IS NULL) AS time2
    FROM partida p
    JOIN sumula_evento s ON s.idPartida = p.idPartida AND s.tipo_evento = 'Gol' AND s.periodo <> 'Pênaltis'
    LEFT JOIN inscricao_atleta i1 ON i1.idEdicao_torneio = p.idEdicao_torneio
        AND i1.idTime = p.idTime1 AND i1.idAtleta = s.idAtleta
    LEFT JOIN inscricao_atleta i2 ON i2.idEdicao_torneio = p.idEdicao_torneio
        AND i2.idTime = p.idTime2 AND i2.idAtleta = s.idAtleta
    GROUP BY p.idPartida
)
SELECT p.idPartida, p.idEdicao_torneio, p.gols_time1, p.gols_time2,
       COALESCE(g.time1, 0) AS sumula_time1, COALESCE(g.time2, 0) AS sumula_time2,
       COALESCE(g.total - g.time1 - g.time2, 0) AS gols_sem_equipe_univoca
FROM partida p
LEFT JOIN gols g ON g.idPartida = p.idPartida
WHERE p.gols_time1 <> COALESCE(g.time1, 0) OR p.gols_time2 <> COALESCE(g.time2, 0)
   OR COALESCE(g.total - g.time1 - g.time2, 0) > 0
ORDER BY p.idPartida;

-- 12. COLUNAS E REGRAS DAS DUAS CHAVES ESTRANGEIRAS COMPOSTAS DA PARTIDA
SELECT k.CONSTRAINT_NAME, k.ORDINAL_POSITION, k.COLUMN_NAME,
       k.REFERENCED_TABLE_NAME, k.REFERENCED_COLUMN_NAME, r.DELETE_RULE, r.UPDATE_RULE
FROM information_schema.KEY_COLUMN_USAGE k
JOIN information_schema.REFERENTIAL_CONSTRAINTS r
    ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
    AND r.TABLE_NAME = k.TABLE_NAME
WHERE k.TABLE_SCHEMA = DATABASE() AND k.TABLE_NAME = 'partida'
  AND k.CONSTRAINT_NAME IN ('fk_partida_inscricao_time1', 'fk_partida_inscricao_time2')
ORDER BY k.CONSTRAINT_NAME, k.ORDINAL_POSITION;

-- 13. CONTEXTO DA AUDITORIA E REGRA DE TIMES DISTINTOS
SELECT DATABASE() AS esquema, @@SESSION.foreign_key_checks AS chaves_estrangeiras_ativas;

SELECT COUNT(*) AS partidas_invalidas
FROM partida
WHERE idTime1 = idTime2;

-- Os dois gatilhos devem validar NEW.idTime1 e NEW.idTime2 e sinalizar SQLSTATE 45000.
SELECT TRIGGER_NAME, EVENT_MANIPULATION, ACTION_TIMING, ACTION_STATEMENT
FROM information_schema.TRIGGERS
WHERE TRIGGER_SCHEMA = DATABASE() AND EVENT_OBJECT_TABLE = 'partida'
ORDER BY TRIGGER_NAME;
