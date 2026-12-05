# CRUD de futsal universitário

Este é o módulo de inscrição de atletas e consulta de elencos da Entrega 2. Ele roda no navegador e no terminal. Cada atleta pertence a um time e cada time pode ter até 15 atletas. O servidor Node.js recebe os pedidos do navegador e executa as consultas SQL no MySQL. O menu de terminal também usa esse banco. Os cadastros ficam no MySQL entre uma execução e outra.

## Pastas do projeto

| Pasta | Conteúdo |
| --- | --- |
| [js/](js/) | Todo o JavaScript do projeto, incluindo servidor, menu do terminal e comportamento de cada página no navegador. |
| [sql/](sql/) | Scripts de criação, carga e consulta do banco do trabalho. |
| [html/](html/) | Páginas de login, visitante, elencos e dos três perfis. |
| [css/](css/) | Estilos do site e dos painéis de perfil. |
| [docs/](docs/) | PDF dos requisitos e da matriz de rastreabilidade. |
| [modelo/](modelo/) | Modelo do MySQL Workbench, cópia de segurança e imagem do diagrama. |

## Como rodar o site pelo VS Code

1. Inicie o MySQL 8 e abra a pasta do projeto no VS Code. No terminal, use Node.js 22.9 ou superior e execute:

```powershell
npm.cmd install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

2. Preencha `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD` e `DB_NAME` no `.env`. Na primeira execução, prepare as tabelas e a conta administrativa com uma conexão MySQL que possa criá-las:

```powershell
npm.cmd run preparar-web
```

O comando usa as definições de `sql/ddl_futsal.sql` para criar as tabelas ausentes. Na primeira criação da conta `admin@ufes.br`, mostra a senha gerada no terminal. Guarde-a. Nas próximas execuções, a conta conserva a senha. É possível escolher outro e-mail passando-o após `--`.

Para demonstrar o campeonato em um banco novo, prepare a estrutura com `npm.cmd run preparar-web -- --somente-tabelas` e importe `sql/dml_futsal.sql` uma única vez nas tabelas vazias de `futsal_db`. A carga já cria as três contas de demonstração, por isso use `--somente-tabelas` antes da importação. O arquivo usa IDs da carga original. Se já houver dados, use outro banco para a demonstração.

3. Inicie o servidor e abra [o site local](http://localhost:3000):

```powershell
npm.cmd run web
```

Mantenha o terminal aberto enquanto usa o site. Pressione **Ctrl+C** para encerrar o servidor web. Para abrir o menu de times e atletas no terminal, use `npm.cmd start`.

### Contas de demonstração

As três contas abaixo já vêm na carga `sql/dml_futsal.sql`. Para configurá-las em um banco de simulação já existente, execute `npm.cmd run preparar-web -- --contas-teste`. Esse comando ativa as contas e aplica as senhas abaixo, inclusive se já existirem. O início normal do servidor preserva as alterações de senha e bloqueios feitos pelo administrador.

| Perfil | E-mail | Senha de demonstração |
| --- | --- | --- |
| Administrador | `admin@ufes.br` | `admin1234` |
| Comissão organizadora | `comissao@ufes.br` | `comissao1234` |
| Mesário | `mesario@ufes.br` | `mesario1234` |

### O que cada perfil pode fazer

| Perfil | Operações |
| --- | --- |
| Visitante | Listar times, consultar jogadores, classificação e artilharia por torneio, sem login. |
| Administrador | Cadastrar, consultar, editar e excluir usuários, torneios, times, inscrições, atletas, partidas, eventos, árbitros e escalas. Também pode redefinir senhas, bloquear contas e abrir a tela de elencos para transferir atletas. |
| Comissão organizadora | Gerenciar torneios, times, elencos, inscrições, grupos, homologação, agendamento e escalas de arbitragem. Agravar um cartão vermelho de um para dois jogos. |
| Mesário | Consultar torneios, partidas e elencos por torneio. Lançar gols e pênaltis no placar e gerenciar eventos da súmula, respeitando as decisões disciplinares da comissão. |

Para experimentar os perfis, entre como administrador e use **Usuários → Cadastrar usuário**. Informe e-mail, senha, perfil e situação ativa. Depois clique em **Sair** e entre com a nova conta. O visitante entra pelo botão **Entrar como visitante**.

O login consulta a tabela `usuario`. O servidor verifica a sessão e o perfil antes de liberar cada operação. O navegador recebe os dados do painel de `/api/painel/` e envia os formulários à API. A classificação usa os placares da fase de grupos, a marca de classificado vem da inscrição e a artilharia conta os gols da súmula. A tela considera encerradas as partidas cuja data e hora já passaram; o placar é informado no formulário da partida.

## Exemplo pelo terminal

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

### `sql/ddl_futsal.sql` — estrutura do banco

- `time` guarda ID, nome, sigla de até três caracteres e curso.
- `atleta` guarda ID, time, nome, matrícula, número da camisa e posição.
- `PRIMARY KEY` identifica cada registro. `AUTO_INCREMENT` gera os IDs. `FOREIGN KEY` exige um time existente para cada atleta.
- `UNIQUE` impede siglas repetidas, matrículas repetidas e duas camisas iguais no mesmo time. `CHECK` limita a camisa ao intervalo de 1 a 99. `ENUM` define as quatro posições possíveis.

O DDL atual define a matrícula como `VARCHAR(10)`. A interface aceita até dez caracteres e conserva os zeros à esquerda.

### Arquivos de configuração

| Arquivo | Para que serve |
| --- | --- |
| `package.json` | Define o comando de início, a versão mínima do Node.js e a dependência `mysql2`, que conecta o programa ao MySQL. |
| `package-lock.json` | Registra as versões exatas instaladas pelo npm para reproduzir a instalação. |
| `.env.example` | Serve de modelo para preencher a conexão local em `.env`. |
| `.gitignore` | Mantém a senha do `.env` e a pasta de dependências `node_modules` fora do Git. |
