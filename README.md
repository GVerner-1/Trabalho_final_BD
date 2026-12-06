# CRUD de futsal universitário

A Copa UFES é um sistema de gestão de campeonatos universitários de futsal. O CRUD de times e atletas funciona no navegador e no terminal. Cada atleta tem um time atual, e cada elenco atual pode ter até 15 atletas. O MySQL é a única fonte persistente dos registros. O servidor e o terminal executam `INSERT`, `SELECT`, `UPDATE` e `DELETE` com `mysql2`. A carga de demonstração é um script SQL. Os dados mantidos no navegador servem à apresentação, à seleção e aos filtros temporários, e as sessões de login têm finalidade de autenticação.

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

Para usar um banco existente com as tabelas, os gatilhos e as contas já configurados, siga direto para o passo 3. `preparar-web` cria tabelas e gatilhos ausentes com uma conta MySQL autorizada. O instalador interpreta as diretivas `DELIMITER` no arquivo e envia cada `CREATE TRIGGER` inteiro pelo `mysql2`. `DELIMITER` pertence ao cliente SQL. Alterações em tabelas existentes precisam de migração própria. O arquivo `ddl_futsal.sql` completo é destinado à recriação da base de exemplo. [Manual do MySQL sobre delimitadores](https://dev.mysql.com/doc/refman/8.4/en/stored-programs-defining.html)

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

O login consulta a tabela `usuario`. O servidor verifica a sessão e o perfil antes de liberar cada operação. O navegador recebe os dados do painel de `/api/painel/` e envia os formulários à API. A classificação usa os placares da fase de grupos, a marca de classificado vem da inscrição e a artilharia conta os gols da súmula. A tela considera encerradas as partidas cuja data e hora já passaram. O placar é informado no formulário da partida.

## Integridade de partidas

Cada partida referencia duas inscrições da mesma edição em `inscricao_equipe`, cuja chave primária é `(idEdicao_torneio, idTime)`. A `fk_partida_inscricao_time1` usa `(idEdicao_torneio, idTime1)` e a `fk_partida_inscricao_time2` usa `(idEdicao_torneio, idTime2)`. Ambas usam `ON DELETE RESTRICT` e `ON UPDATE RESTRICT`, impedindo excluir ou trocar a chave de uma inscrição usada em uma partida. Campos como grupo e situação de classificação ainda podem ser editados.

O servidor verifica se a edição existe, se as equipes são diferentes e se ambas estão inscritas. A consulta parametrizada usa a mesma transação do cadastro. Os formulários de Administrador e Comissão usam as inscrições retornadas pela API para limitar as opções à edição selecionada. A validação de conflitos da agenda permanece ativa. Segundo o teste manual informado pelo responsável do projeto, o MySQL retornou **1452** ao tentar atribuir à partida 1 o time 99, que não estava inscrito na edição 1. Esse teste de escrita não precisa ser repetido no banco em uso.

A bateria original mostrou que o SQL direto aceitava `idTime1 = idTime2`. Conforme o teste manual informado pelo responsável, a tentativa de adicionar um `CHECK` encontrou o erro MySQL **3823** por envolver colunas usadas em chaves estrangeiras com atualização em cascata. A solução adotada usa `trg_partida_times_distintos_insert` (`BEFORE INSERT`) e `trg_partida_times_distintos_update` (`BEFORE UPDATE`). Ambos rejeitam `NEW.idTime1 = NEW.idTime2` com SQLSTATE **`45000`**, erro **1644** e a mensagem `Uma partida deve possuir dois times distintos.`.

No banco principal, o responsável relatou que os testes manuais de inserção e atualização inválidas foram rejeitados com 1644 e que executou `ROLLBACK` em seguida. A auditoria somente leitura confirmou os dois gatilhos, as chaves compostas e zero partidas com equipes iguais ou sem inscrição. A bateria completa após a correção continua pendente. [Relatório de testes](docs/relatorio_testes_crud.md)

No MySQL 8.4, ações em cascata de chaves estrangeiras não disparam gatilhos na tabela filha. Os gatilhos garantem a regra nas gravações diretas em `partida`. No modelo atual, as chaves compostas restringem mudanças nas chaves das inscrições usadas em partidas, e a API não edita chaves primárias de times e edições. Alterações administrativas de identificadores exigem revisão das relações e da integridade após a operação. [Manual do MySQL sobre chaves estrangeiras](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html)

Para auditar uma instalação, selecione o esquema no Workbench e execute [consultas_dql.sql](sql/consultas_dql.sql). O script conta as dez tabelas, inspeciona as chaves compostas e os gatilhos, e lista inconsistências de partidas e súmulas sem gravar registros. Para testar o formulário, reinicie com `npm.cmd run web`, abra **Partidas → Cadastrar partida** como Administrador ou Comissão e alterne entre duas edições. Confira a lista de times, a limpeza de escolhas incompatíveis e a exclusão recíproca entre os campos. Feche sem salvar se estiver usando o banco corrente.

### Atualização do modelo no Workbench

1. O `.mwb` salvo contém as dez tabelas e as 14 chaves estrangeiras do DDL, incluindo as duas chaves compostas. Os gatilhos ainda não constam no arquivo. Para incorporá-los, abra o Workbench e use **Database → Reverse Engineer** em um modelo novo, na conexão com o `futsal_db`.
2. Selecione apenas o esquema da Copa UFES. Em **Select Objects**, importe as dez tabelas e marque **Place imported objects on a diagram**. Conclua em **Execute → Next → Finish**.
3. Abra o diagrama EER e confira em **partida → Foreign Keys** os dois vínculos com `inscricao_equipe`. Verifique a ordem das colunas e as regras `RESTRICT` de exclusão e atualização.
4. Abra **partida → Triggers**, selecione `BEFORE INSERT` e `BEFORE UPDATE` e confira os nomes, a comparação dos dois times e o `SIGNAL SQLSTATE '45000'`. Gatilhos são objetos associados à tabela e podem não aparecer no desenho do EER.
5. Salve o resultado como outro `.mwb` e compare-o com o modelo anterior antes de substituir o arquivo de entrega. A engenharia reversa lê a estrutura existente. [Manual de engenharia reversa](https://dev.mysql.com/doc/workbench/en/wb-reverse-engineer-live.html) · [Editor de gatilhos](https://dev.mysql.com/doc/workbench/en/wb-table-editor-triggers-tab.html)

### Dicionário de dados e matriz de rastreabilidade

Concilie o dicionário com o DDL das dez tabelas: `edicao_torneio`, `time`, `arbitro`, `usuario`, `inscricao_equipe`, `atleta`, `inscricao_atleta`, `partida`, `partida_arbitro` e `sumula_evento`. No verbete de `partida`, registre as duas chaves compostas e a regra de negócio **os dois times de um confronto devem ser distintos**, com os eventos dos gatilhos, a condição e o erro. Documente a chave de `inscricao_atleta`, sua associação com a equipe por edição e a diferença entre esse vínculo e `atleta.idTime`. O PDF acadêmico precisa incorporar essas referências na próxima revisão.

Na matriz acadêmica, registre que cadastrar ou editar partidas consulta `edicao_torneio` e `inscricao_equipe` e grava `partida`. A exclusão de inscrição consulta `partida` e só exclui de `inscricao_equipe` quando os vínculos permitem. A consulta de elenco por edição lê `edicao_torneio`, `inscricao_equipe`, `inscricao_atleta` e `atleta`. Revise os demais requisitos usando as operações efetivamente disponíveis para autenticação, cadastros, escalas, súmula e relatórios. A matriz permanece na documentação.

## Proposta futura para preservar o histórico

- Mantenha `atleta.idTime` para o elenco atual e use `inscricao_atleta` para o histórico por edição. Defina no regulamento se uma transferência durante a edição é permitida. Se for, registre a vigência da inscrição e exija que o vínculo seja válido na data da partida. Se for proibida, considere uma chave única para `(idEdicao_torneio, idAtleta)` após revisar duplicidades.
- Vincule cada evento à equipe representada e à inscrição válida na partida. Hoje a validação de novos eventos usa o time atual do atleta, e o evento guarda a partida, o atleta e os dados disciplinares. Ao migrar, preserve gols, cartões e suspensões e separe os casos ambíguos para revisão manual. O time atual sozinho não comprova a equipe de um evento antigo.
- Calcule a artilharia pela equipe registrada no evento e concilie o placar por equipe com a súmula antes de confirmar o resultado. Trate a disputa de pênaltis separadamente dos gols do jogo. As consultas de auditoria já permitem localizar divergências e gols sem atribuição histórica unívoca. A conciliação automática e a migração histórica ficam para uma etapa posterior.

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
