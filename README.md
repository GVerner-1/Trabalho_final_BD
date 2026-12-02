# CRUD de futsal universitário

Este é o módulo de inscrição de atletas e consulta de elencos da Entrega 2. Ele roda no terminal. Cada atleta pertence a um time e cada time pode ter até 15 atletas. O Node.js executa o SQL diretamente nas funções acionadas pelo menu. Os cadastros ficam no MySQL entre uma execução e outra.

## Pastas do projeto

| Pasta | Conteúdo |
| --- | --- |
| [js/](js/) | Menu do terminal, leitura dos campos e operações de times e atletas. |
| [sql/](sql/) | Esquema mínimo do CRUD e scripts de criação e carga do banco completo. |
| [docs/](docs/) | PDF dos requisitos e da matriz de rastreabilidade. |
| [modelo/](modelo/) | Modelo do MySQL Workbench, cópia de segurança e imagem do diagrama. |

## Como executar

1. Use Node.js 22.9 ou superior e um servidor MySQL 8 em execução.
2. Se você já importou o banco `futsal_db` do trabalho, pode usar os times e atletas que já estão nele. Para começar com um banco vazio, abra `sql/esquema.sql` no MySQL Workbench e execute o arquivo. Ele cria o banco e as duas tabelas necessárias com `IF NOT EXISTS`.
3. Abra o PowerShell na pasta deste projeto e execute os comandos abaixo.

```powershell
npm.cmd install
Copy-Item .env.example .env
```

4. Abra a cópia `.env`. Em `DB_USER` e `DB_PASSWORD`, coloque o usuário e a senha da sua conexão do MySQL. Se ela usa outro endereço ou porta, ajuste `DB_HOST` e `DB_PORT`. A variável `DB_NAME` indica o banco.
5. Inicie o menu.

```powershell
npm.cmd start
```

## Um exemplo para apresentar

| Etapa | Ação no menu | O que observar |
| --- | --- | --- |
| 1 | Escolha **1** e cadastre o time Corujas, de sigla COR e curso Computação. | O programa mostra o ID gerado pelo MySQL. Use esse ID nas próximas etapas. |
| 2 | Escolha **5**, informe o ID do time e cadastre Ana, matrícula 000123, camisa 7, posição Ala. | O programa mostra o ID da atleta. A matrícula mantém os zeros à esquerda. |
| 3 | Escolha **6** e informe o ID do time. | O elenco mostra Ana e a ocupação de 1/15. |
| 4 | Escolha **7**, informe o ID da atleta e troque a camisa para 10. | Na edição, Enter mantém o valor entre colchetes. Consulte o elenco novamente para ver a alteração. |
| 5 | Escolha **0**, abra o programa de novo e consulte o elenco. | A alteração continua gravada no MySQL. |
| 6 | Tente excluir o time em **4**. Depois exclua a atleta em **8** e o time em **4**. | O primeiro pedido encontra um vínculo. Após remover a atleta, o time do exemplo pode ser excluído. |

As opções **2** e **3** permitem listar os times e editar nome, sigla e curso. Para transferir um atleta, use **7** e altere o ID do time.

## O que cada parte faz

### `js/menu.js` — conexão e escolha da operação

- `mysql.createConnection` abre a conexão usando a configuração do `.env`. A mesma conexão atende às escolhas feitas durante a sessão.
- O objeto `acoes` associa cada número do menu a uma função. As opções de edição passam `true` para abrir o cadastro existente.
- O laço `while` lê as escolhas até o usuário digitar **0**. Se uma operação falhar, o menu mostra o motivo. Por exemplo, o MySQL impede a exclusão de um atleta citado em uma súmula.
- O bloco `finally` encerra a conexão. Ao terminar, o programa também fecha a entrada do terminal.

### `js/entrada.js` — leitura e validação

- `ler` apresenta a pergunta, espera uma linha e remove os espaços das pontas. Durante a edição, uma resposta vazia conserva o valor atual.
- `texto` exige um valor preenchido e confere o limite de caracteres. A matrícula passa por essa função como texto.
- `inteiro` aceita dígitos e verifica os limites do campo. Os IDs começam em 1. A camisa vai de 1 a 99.
- `fecharEntrada` libera o terminal ao sair.

### `js/times.js` — cadastro de equipes

| Função | Como funciona |
| --- | --- |
| `listarTimes` | Executa `SELECT` e mostra ID, nome, sigla e curso em ordem de nome. |
| `salvarTime` | Lê nome, sigla e curso. No cadastro, usa `INSERT` e mostra o novo ID. Na edição, busca os dados atuais e usa `UPDATE ... WHERE idTime = ?`. |
| `excluirTime` | Executa `DELETE` para o ID informado. A chave estrangeira protege um time que ainda tem atletas ou outros vínculos no banco completo. |

### `js/atletas.js` — inscrição e elenco

| Função | Como funciona |
| --- | --- |
| `consultarElenco` | Busca o nome do time e seleciona os atletas com aquele `idTime`, em ordem de camisa. Distingue uma equipe vazia de um ID inexistente. |
| `salvarAtleta` | Lê time, nome, matrícula, camisa e posição. No cadastro, insere uma linha. Na edição, busca o atleta pelo ID e atualiza a linha existente. Aceita a grafia “Pivô” do terminal e grava `Pivo`, como definido no banco. |
| `excluirAtleta` | Remove o atleta pelo ID. Usa a quantidade de linhas afetadas para informar se encontrou o cadastro. |

A inscrição e a transferência precisam conferir a última vaga antes de gravar. Por isso, `salvarAtleta` abre uma transação e usa `SELECT ... FOR UPDATE` na linha do time de destino. Se duas sessões tentarem ocupar a última vaga, a segunda aguarda a primeira e consulta o elenco atualizado. Na edição, a contagem desconsidera o próprio atleta. A função também verifica se algum colega já usa a camisa. `commit` confirma a operação e `rollback` desfaz a tentativa em caso de erro.

Os sinais `?` nos comandos SQL marcam os lugares dos valores. Por exemplo, em `DELETE FROM atleta WHERE idAtleta = ?`, o Node.js envia o ID separadamente ao chamar `banco.execute`. A cláusula `WHERE` limita a exclusão ao atleta escolhido.

### `sql/esquema.sql` — estrutura do banco

- `time` guarda ID, nome, sigla de até três caracteres e curso.
- `atleta` guarda ID, time, nome, matrícula, número da camisa e posição.
- `PRIMARY KEY` identifica cada registro. `AUTO_INCREMENT` gera os IDs. `FOREIGN KEY` exige um time existente para cada atleta.
- `UNIQUE` impede siglas repetidas, matrículas repetidas e duas camisas iguais no mesmo time. `CHECK` limita a camisa ao intervalo de 1 a 99. `ENUM` define as quatro posições possíveis.

O esquema acompanha as duas tabelas de `sql/ddl_futsal.sql` do ZIP. Há uma diferença entre as referências. Esse DDL aceita matrículas de até 20 caracteres, enquanto o PDF e o modelo do Workbench indicam 10. O menu usa o limite de 20 do DDL. Se seu banco foi criado pelo modelo de 10, o próprio MySQL aplica esse limite.

### Arquivos de configuração

| Arquivo | Para que serve |
| --- | --- |
| `package.json` | Define o comando de início, a versão mínima do Node.js e a dependência `mysql2`, que conecta o programa ao MySQL. |
| `package-lock.json` | Registra as versões exatas instaladas pelo npm para reproduzir a instalação. |
| `.env.example` | Serve de modelo para preencher a conexão local em `.env`. |
| `.gitignore` | Mantém a senha do `.env` e a pasta de dependências `node_modules` fora do Git. |
