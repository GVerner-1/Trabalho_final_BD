# Relatório de testes de integração — Copa UFES

## Objetivo e resultado

Em 5 de dezembro de 2026, antes da adoção dos gatilhos, a suíte executou **15 cenários** contra o MySQL local. **14 foram aprovados, 1 foi reprovado e nenhum deixou de ser executado.** O executor do Node.js contabilizou também o teste pai, com 16 testes, 15 aprovados e 1 `todo`. Naquela execução, o MySQL aceitou via SQL direto uma partida com a mesma equipe dos dois lados. A aplicação já rejeitava o cadastro com HTTP 400. A inserção direta foi revertida. A linha da tabela de evidências abaixo preserva o resultado daquela execução.

O objetivo foi confirmar que as operações gravam no MySQL, que os dados continuam disponíveis após reiniciar o Node.js e que as regras de acesso e de integridade bloqueiam operações inválidas. Os registros foram criados no MySQL com o prefixo `TESTE_CRUD_` e um identificador aleatório por execução. Não foram usados dados pessoais do banco principal.

## Correção posterior no esquema principal

Segundo o relato do responsável, a tentativa de impor `CHECK (idTime1 <> idTime2)` retornou o erro **3823** porque as colunas participam de chaves estrangeiras com atualização em cascata. Após o backup, ele criou `trg_partida_times_distintos_insert` e `trg_partida_times_distintos_update` no `futsal_db`. O primeiro roda em `BEFORE INSERT` e o segundo em `BEFORE UPDATE`. Ambos comparam os valores em `NEW` e sinalizam SQLSTATE `45000`, erro **1644**, com a mensagem `Uma partida deve possuir dois times distintos.`.

| Verificação posterior | Resultado | Evidência |
| --- | --- | --- |
| `INSERT` direto com times iguais | Aprovado, rejeição com 1644 | Teste manual informado pelo responsável |
| `UPDATE` direto que deixa os times iguais | Aprovado, rejeição com 1644 | Teste manual informado pelo responsável |
| `ROLLBACK` após os testes | Executado | Relato do responsável |
| `SELECT DATABASE()` e metadados dos gatilhos | `futsal_db`, gatilhos `BEFORE INSERT` e `BEFORE UPDATE` com o corpo idêntico ao DDL após normalizar espaços | Auditoria somente leitura com 16 consultas |
| Partidas com times iguais ou sem inscrição de uma equipe | 0 em cada consulta | Auditoria somente leitura |
| Chaves compostas e verificação de FKs | Dois vínculos com `RESTRICT` e `foreign_key_checks = 1` na sessão da auditoria | Metadados do MySQL |
| Reexecução integral após a correção | Não executada | A suíte foi revisada para esperar `45000`/`1644` e a mensagem nos dois comandos. O esquema de testes não foi usado nesta etapa. |

Os dois gatilhos foram incorporados aos arquivos DDL sem reaplicação. No MySQL 8.4, ações em cascata não disparam gatilhos nas tabelas filhas. Nesta modelagem, as chaves compostas também restringem alterações da chave de uma inscrição referenciada, e a aplicação mantém os identificadores primários estáveis. Alterações diretas de chaves de catálogo exigem análise separada. [Manual do MySQL sobre chaves estrangeiras](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html)

## Ambiente e isolamento

| Componente | Ambiente usado |
| --- | --- |
| Sistema | Windows, PowerShell |
| Node.js e npm | 26.14.0 e 11.21.3 |
| MySQL e driver | MySQL 8.4.13 e `mysql2` 3.26.0 |
| Navegador | Microsoft Edge 158.0.4370.61 em modo headless, com perfil temporário |
| Esquema e servidor | `futsal_db_teste`, API `127.0.0.1:3001` |
| Servidor principal | `127.0.0.1:3000`, mantido em execução |

O servidor de aplicação usa `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` e `PORT`. O comando `npm run web` carrega `.env` quando ele existe. A suíte lê exclusivamente `.env.test` para a conexão, passa os valores explicitamente ao processo filho e verifica o esquema com `SELECT DATABASE()`. Antes de permitir escritas pela API, autentica uma conta criada naquela execução e confirma seu marcador no painel. Após cada reinício, refaz essa confirmação. A conta MySQL de testes tem apenas `SELECT`, `INSERT`, `UPDATE` e `DELETE` sobre o nome literal do esquema de testes. Uma consulta ao esquema original feita com essa conta foi negada. [Manual do MySQL sobre GRANT](https://dev.mysql.com/doc/refman/8.4/en/grant.html)

O DDL de testes preserva os dez blocos `CREATE TABLE` do DDL atualizado, incluindo as duas chaves entre `partida` e `inscricao_equipe`. O provisionamento selecionou um esquema novo e conferiu o destino antes de criar as tabelas e configurar os privilégios. Nenhum SQL destrutivo foi executado, e as chaves estrangeiras ficaram habilitadas. A base original recebeu apenas consultas de verificação. As contagens das dez tabelas eram iguais antes e depois dos testes. O `.env` original e o processo da aplicação principal foram preservados. O esquema de testes foi mantido, com registros de exemplo, e os processos da API de testes e do navegador foram encerrados.

## Endpoint, perfil e cobertura

- **Login e sessões.** `POST /api/login` autentica, `POST /api/sair` invalida a sessão e `GET /api/painel/:perfil` verifica o acesso. O Visitante consulta o painel público e os elencos por torneio. Os painéis restritos rejeitam acesso sem sessão ou com perfil diferente.
- **Times e atletas.** `GET /api/times` e `GET /api/times/:id/atletas` consultam os registros. `POST /api/times`, `POST /api/atletas` e `PUT` e `DELETE` nos caminhos com identificador permitem gravar como Administrador ou Comissão.
- **Cadastros do painel.** `POST /api/{torneios,arbitros,usuarios,inscricoes,partidas,escalas,sumula}` cria registros. `PUT` e `DELETE` usam o mesmo recurso com seus identificadores, incluindo dois segmentos para inscrições e escalas. As leituras foram conferidas nas listas de `GET /api/painel/administrador`.
- **Elenco histórico.** `GET /api/torneios/:id/elencos` consulta `inscricao_atleta`. A aplicação não oferece endpoints de criação, atualização ou exclusão dessa entidade. A suíte inseriu e removeu o vínculo de teste por SQL para preparar e limpar o cenário de leitura.
- **Escrita por perfil.** O Administrador pode gravar os nove cadastros expostos. A Comissão também grava times, atletas, torneios, árbitros, inscrições, partidas e escalas, e pode agravar suspensões pela edição da súmula. O Mesário registra eventos de súmula e pode atualizar os campos de placar da partida. O teste confirmou operações autorizadas nos três perfis e verificou com `SELECT` que as requisições negadas não alteraram os registros.

### Matriz das evidências de CRUD pela aplicação

| Entidade | CREATE | READ | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `edicao_torneio` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `time` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `arbitro` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `usuario` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `inscricao_equipe` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `atleta` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `inscricao_atleta` | NAO IMPLEMENTADO | APROVADO NO MYSQL REAL | NAO IMPLEMENTADO | NAO IMPLEMENTADO |
| `partida` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `partida_arbitro` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |
| `sumula_evento` | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL | APROVADO NO MYSQL REAL |

Esta matriz registra resultados de testes. Os registros do sistema são persistidos no MySQL. Arrays usados para exibição, sessões de autenticação em memória e preferências temporárias de interface têm funções independentes do armazenamento de cadastros.

## Evidências de integridade e transação

| Cenário | Esperado | Observado |
| --- | --- | --- |
| Partida com time inexistente ou existente sem inscrição | Bloqueio no servidor e no banco | HTTP 409 no servidor e MySQL `1452` (`ER_NO_REFERENCED_ROW_2`) por SQL direto |
| Partida com os dois times iguais | Bloqueio no servidor e no banco | HTTP 400 no servidor. **Reprovado no MySQL**, que aceitou a inserção. A transação foi revertida. |
| Excluir inscrição usada por uma partida | Bloqueio nos dois caminhos | HTTP 409 por validação do servidor e MySQL `1451` (`ER_ROW_IS_REFERENCED_2`) por SQL direto |
| Excluir time com atleta vinculado | Bloqueio pela FK | A API retornou HTTP 409 e o MySQL retornou `1451` por SQL direto |
| Matrícula e e-mail duplicados | Bloqueio pelo `UNIQUE` | HTTP 409 na API e MySQL `1062` (`ER_DUP_ENTRY`) por SQL direto |
| Camisa duplicada no mesmo time | Bloqueio no servidor e no banco | HTTP 409 pela validação do servidor e MySQL `1062` por SQL direto |
| Camisa zero | Bloqueio no servidor e no banco | HTTP 400 na API e MySQL `3819` (`ER_CHECK_CONSTRAINT_VIOLATED`) por SQL direto |
| Atleta com time inexistente | Bloqueio no servidor e no banco | HTTP 404 na API e MySQL `1452` por SQL direto |
| Operação sem permissão ou com sessão encerrada | Recusa e ausência de alterações | HTTP 401 sem sessão ou após logout e HTTP 403 em acessos de outro perfil. Os `SELECT` confirmaram que as escritas negadas não ocorreram. |

Para comprovar o `ROLLBACK`, a suíte iniciou uma transação no MySQL, fez um `UPDATE` válido e enxergou a alteração na própria conexão. A segunda conexão continuou vendo o valor anterior. Um `INSERT` dependente falhou por matrícula duplicada. Depois do `ROLLBACK`, o `SELECT` independente confirmou que o nome original foi preservado e o atleta da operação não existia. Os `INSERT`, `UPDATE` e `DELETE` válidos da API foram observados pela segunda conexão depois das respostas, evidenciando a confirmação das transações. Sete requisições inválidas consecutivas ultrapassaram o tamanho do conjunto de cinco conexões, e a API continuou respondendo. Também foi confirmada a liberação da trava de agenda.

### SQL executado

No provisionamento, executaram-se `CREATE SCHEMA`, `USE`, os dez `CREATE TABLE` e comandos de conta e privilégios restritos ao esquema de testes. A suíte executou `SELECT DATABASE()`, `SELECT VERSION()`, `SHOW GRANTS`, consultas ao `information_schema`, `SELECT` parametrizados para conferência e o `SELECT IS_FREE_LOCK(...)` para a agenda. A aplicação executou `INSERT`, `SELECT`, `UPDATE` e `DELETE` reais. A suíte também executou `INSERT` direto das contas de teste e do vínculo histórico, `DELETE` desse vínculo, `INSERT` e `DELETE` negativos para verificar as restrições e o `UPDATE` seguido de `INSERT` inválido na transação de rollback. `beginTransaction()`, `commit()`, `rollback()` e o encerramento de conexões usaram o driver real. As credenciais e hashes não constam neste relatório.

## Persistência após reinício

O atleta de teste foi criado pela API e atualizado. Um `SELECT` em outra conexão confirmou a atualização. A suíte encerrou somente o Node.js de testes, iniciou outro processo na mesma porta e verificou que a sessão anterior deixara de valer. Após novo login, o elenco retornou o atleta com o nome e a camisa atualizados. No Edge, o mesmo atleta apareceu depois de recarregar a página, selecionando novamente o time, e depois de sair e entrar pelo formulário. Após excluir o atleta pela API e reiniciar novamente o servidor de testes, ele continuou ausente na API e no MySQL.

## Reprodução

1. Para uma futura rodada autorizada, use um esquema de testes provisionado com a versão atual de `sql/ddl_teste.sql`. O esquema usado na bateria original pode ainda estar sem os gatilhos. Para preservar esse esquema, use um novo nome de teste. Após configurar o `.env.test` para esse ambiente, execute na raiz do projeto:

   ```powershell
   npm.cmd run test:integration
   ```

2. Em outro ambiente, revise `sql/ddl_teste.sql` e execute-o com uma conta MySQL autorizada a criar o esquema de testes. Se `futsal_db_teste` já existir, escolha um nome exclusivo no formato `futsal_db_teste_<sufixo>` e ajuste apenas as instruções `CREATE SCHEMA` e `USE` da cópia a executar. Use um usuário próprio vinculado ao endereço local, com `SELECT`, `INSERT`, `UPDATE` e `DELETE` exclusivamente no esquema escolhido. Ao conceder os privilégios por esquema, escape os sublinhados quando `partial_revokes` estiver desativado. [Manual do MySQL sobre GRANT](https://dev.mysql.com/doc/refman/8.4/en/grant.html)
3. Copie `.env.test.example` para `.env.test`, que é ignorado pelo Git, e preencha os dados da conta de testes. Use a porta 3001 ou outra porta livre diferente de 3000. A suíte verifica os privilégios e aborta se a conta tiver acesso indevido. Se o ambiente não tiver um navegador Chromium localizado automaticamente, informe o executável em `TEST_BROWSER` ou faça a conferência visual manualmente.

## Limitações

- Na bateria original, o teste contra times iguais era um `todo`. A versão atual da suíte exige o bloqueio de `INSERT` e `UPDATE`. Os testes manuais no banco principal confirmam a correção reportada, e a matriz mantém os resultados da bateria original até uma nova execução integral no ambiente isolado.
- Os testes de escrita foram feitos pela API web. O menu de terminal não foi executado. A suíte cobre os fluxos solicitados, sem medir carga ou concorrência intensa.
- A autenticação do driver e a criação dos processos exigiram ajustes no ambiente local. A execução final usou o processo isolado autorizado, sem mudar o código ou o ambiente da aplicação principal.
