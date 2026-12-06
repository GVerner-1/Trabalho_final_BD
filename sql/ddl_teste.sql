-- Esquema exclusivo da integracao. O CREATE SCHEMA falha se este nome ja existir.
CREATE SCHEMA `futsal_db_teste` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `futsal_db_teste`;

CREATE TABLE `edicao_torneio` (
  `idEdicao_torneio` INT NOT NULL AUTO_INCREMENT,
  `nome_torneio` VARCHAR(100) NOT NULL,
  `semestre_ano` VARCHAR(10) NOT NULL,
  `data_inicio` DATE NOT NULL,
  `data_fim` DATE NOT NULL,
  `duracao_partida` INT NOT NULL,
  `tipo_cronometro` ENUM('Continuo', 'Paralisado') NOT NULL,
  PRIMARY KEY (`idEdicao_torneio`),
  CONSTRAINT `ck_edicao_datas` CHECK (`data_fim` >= `data_inicio`),
  CONSTRAINT `ck_edicao_duracao` CHECK (`duracao_partida` > 0)
) ENGINE=InnoDB;

CREATE TABLE `time` (
  `idTime` INT NOT NULL AUTO_INCREMENT,
  `nome` VARCHAR(100) NOT NULL,
  `sigla` VARCHAR(3) NOT NULL,
  `curso` VARCHAR(100) NOT NULL,
  PRIMARY KEY (`idTime`),
  CONSTRAINT `uk_time_sigla` UNIQUE (`sigla`)
) ENGINE=InnoDB;

CREATE TABLE `arbitro` (
  `idArbitro` INT NOT NULL AUTO_INCREMENT,
  `nome` VARCHAR(100) NOT NULL,
  `cpf` CHAR(11) NOT NULL,
  `telefone` VARCHAR(20) NOT NULL,
  PRIMARY KEY (`idArbitro`),
  CONSTRAINT `uk_arbitro_cpf` UNIQUE (`cpf`)
) ENGINE=InnoDB;

CREATE TABLE `usuario` (
  `idUsuario` INT NOT NULL AUTO_INCREMENT,
  `nome` VARCHAR(100) NOT NULL,
  `email` VARCHAR(100) NOT NULL,
  `senha` VARCHAR(255) NOT NULL,
  `perfil` ENUM('Administrador', 'Mesario', 'Comissao_Organizadora') NOT NULL,
  `ativo` TINYINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`idUsuario`),
  CONSTRAINT `uk_usuario_email` UNIQUE (`email`),
  CONSTRAINT `ck_usuario_ativo` CHECK (`ativo` IN (0, 1))
) ENGINE=InnoDB;

CREATE TABLE `inscricao_equipe` (
  `idEdicao_torneio` INT NOT NULL,
  `idTime` INT NOT NULL,
  `grupo` VARCHAR(10) NOT NULL,
  `classificado` TINYINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`idEdicao_torneio`, `idTime`),
  CONSTRAINT `ck_inscricao_classificado` CHECK (`classificado` IN (0, 1)),
  CONSTRAINT `fk_inscricao_edicao`
    FOREIGN KEY (`idEdicao_torneio`) REFERENCES `edicao_torneio` (`idEdicao_torneio`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_inscricao_time`
    FOREIGN KEY (`idTime`) REFERENCES `time` (`idTime`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE `atleta` (
  `idAtleta` INT NOT NULL AUTO_INCREMENT,
  `idTime` INT NOT NULL,
  `nome` VARCHAR(100) NOT NULL,
  `matricula` VARCHAR(10) NOT NULL,
  `numero_camisa` INT NOT NULL,
  `posicao` ENUM('Goleiro', 'Fixo', 'Ala', 'Pivo') NOT NULL,
  PRIMARY KEY (`idAtleta`),
  CONSTRAINT `uk_atleta_matricula` UNIQUE (`matricula`),
  CONSTRAINT `uk_atleta_time_camisa` UNIQUE (`idTime`, `numero_camisa`),
  CONSTRAINT `ck_atleta_camisa` CHECK (`numero_camisa` BETWEEN 1 AND 99),
  CONSTRAINT `fk_atleta_time`
    FOREIGN KEY (`idTime`) REFERENCES `time` (`idTime`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE `inscricao_atleta` (
  `idEdicao_torneio` INT NOT NULL,
  `idTime` INT NOT NULL,
  `idAtleta` INT NOT NULL,
  PRIMARY KEY (`idEdicao_torneio`, `idTime`, `idAtleta`),
  KEY `idx_inscricao_atleta_atleta` (`idAtleta`),
  CONSTRAINT `fk_inscricao_atleta_equipe`
    FOREIGN KEY (`idEdicao_torneio`, `idTime`)
    REFERENCES `inscricao_equipe` (`idEdicao_torneio`, `idTime`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_inscricao_atleta_atleta`
    FOREIGN KEY (`idAtleta`) REFERENCES `atleta` (`idAtleta`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE `partida` (
  `idPartida` INT NOT NULL AUTO_INCREMENT,
  `idEdicao_torneio` INT NOT NULL,
  `idTime1` INT NOT NULL,
  `idTime2` INT NOT NULL,
  `data_hora` DATETIME NOT NULL,
  `quadra` VARCHAR(100) NOT NULL,
  `fase` ENUM('Grupos', 'Oitavas', 'Quartas', 'Semifinal', 'Final', 'Jogo_Extra') NOT NULL,
  `gols_time1` INT NOT NULL DEFAULT 0,
  `gols_time2` INT NOT NULL DEFAULT 0,
  `penaltis_time1` INT NULL,
  `penaltis_time2` INT NULL,
  PRIMARY KEY (`idPartida`),
  CONSTRAINT `ck_partida_gols` CHECK (`gols_time1` >= 0 AND `gols_time2` >= 0),
  CONSTRAINT `ck_partida_penaltis` CHECK (
    (`penaltis_time1` IS NULL AND `penaltis_time2` IS NULL)
    OR (`penaltis_time1` >= 0 AND `penaltis_time2` >= 0 AND `penaltis_time1` <> `penaltis_time2`)
  ),
  CONSTRAINT `fk_partida_edicao`
    FOREIGN KEY (`idEdicao_torneio`) REFERENCES `edicao_torneio` (`idEdicao_torneio`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_partida_time1`
    FOREIGN KEY (`idTime1`) REFERENCES `time` (`idTime`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_partida_time2`
    FOREIGN KEY (`idTime2`) REFERENCES `time` (`idTime`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_partida_inscricao_time1`
    FOREIGN KEY (`idEdicao_torneio`, `idTime1`) REFERENCES `inscricao_equipe` (`idEdicao_torneio`, `idTime`)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT `fk_partida_inscricao_time2`
    FOREIGN KEY (`idEdicao_torneio`, `idTime2`) REFERENCES `inscricao_equipe` (`idEdicao_torneio`, `idTime`)
    ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE `partida_arbitro` (
  `idPartida` INT NOT NULL,
  `idArbitro` INT NOT NULL,
  `funcao` ENUM('Arbitro_Principal', 'Arbitro_Auxiliar', 'Anotador_Cronometrista') NOT NULL,
  PRIMARY KEY (`idPartida`, `idArbitro`),
  CONSTRAINT `fk_partida_arbitro_partida`
    FOREIGN KEY (`idPartida`) REFERENCES `partida` (`idPartida`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_partida_arbitro_arbitro`
    FOREIGN KEY (`idArbitro`) REFERENCES `arbitro` (`idArbitro`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

CREATE TABLE `sumula_evento` (
  `idSumula_evento` INT NOT NULL AUTO_INCREMENT,
  `idPartida` INT NOT NULL,
  `idAtleta` INT NOT NULL,
  `tipo_evento` ENUM('Gol', 'Cartao_Amarelo', 'Cartao_Vermelho', 'Falta') NOT NULL,
  `minuto_jogo` INT NOT NULL,
  `motivo_ocorrencia` VARCHAR(150) NULL,
  `jogos_suspensao` TINYINT NOT NULL DEFAULT 0,
  `status_suspensao` ENUM('Nao_aplicavel', 'Pendente', 'Cumprida') NOT NULL DEFAULT 'Nao_aplicavel',
  `periodo` ENUM('1° Tempo', '2° Tempo', 'Prorrogação', 'Pênaltis') NOT NULL,
  PRIMARY KEY (`idSumula_evento`),
  CONSTRAINT `ck_sumula_minuto` CHECK (`minuto_jogo` >= 0),
  CONSTRAINT `ck_sumula_suspensao` CHECK (`jogos_suspensao` >= 0),
  CONSTRAINT `fk_sumula_partida`
    FOREIGN KEY (`idPartida`) REFERENCES `partida` (`idPartida`)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `fk_sumula_atleta`
    FOREIGN KEY (`idAtleta`) REFERENCES `atleta` (`idAtleta`)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB;

DELIMITER $$

CREATE TRIGGER trg_partida_times_distintos_insert
BEFORE INSERT ON partida
FOR EACH ROW
BEGIN
    IF NEW.idTime1 = NEW.idTime2 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Uma partida deve possuir dois times distintos.';
    END IF;
END$$

CREATE TRIGGER trg_partida_times_distintos_update
BEFORE UPDATE ON partida
FOR EACH ROW
BEGIN
    IF NEW.idTime1 = NEW.idTime2 THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Uma partida deve possuir dois times distintos.';
    END IF;
END$$

DELIMITER ;
