CREATE DATABASE IF NOT EXISTS futsal_db DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE futsal_db;

CREATE TABLE IF NOT EXISTS `time` (
  `idTime` INT NOT NULL AUTO_INCREMENT,
  `nome` VARCHAR(100) NOT NULL,
  `sigla` CHAR(3) NOT NULL,
  `curso` VARCHAR(100) NOT NULL,
  PRIMARY KEY (`idTime`),
  CONSTRAINT `uk_time_sigla` UNIQUE (`sigla`)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS `atleta` (
  `idAtleta` INT NOT NULL AUTO_INCREMENT,
  `idTime` INT NOT NULL,
  `nome` VARCHAR(100) NOT NULL,
  `matricula` VARCHAR(20) NOT NULL,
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
