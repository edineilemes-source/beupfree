# UpPulse — homologação incremental Dafiti (08/12/2026)

Base verificada: `59af3e12ee02e1eae02029e5c0cf5e9d8ba1f75f`; ponte 1.4.3 instalada; CI posterior `8f50e4f7` aprovado. Issues #183–186 concluídas com sucesso, todos os resultados sem gravação.

| Feed | Linhas | Baseline | Novos elegíveis | Preflight preço |
|---|---:|---:|---:|---:|
| 53075 | 328686 | 20577 | 6767 | 16/16 |
| 53089 | 212317 | 32765 | 11866 | 39/39 |
| 53091 | 154665 | 21626 | 4587 | 25/25 |
| Total | 695668 | 74968 | 23220 | 80/80 |

Presença: 27759 mesma seção, 1711 conflitos, 45498 ausências, zero migração/múltiplos/insuficientes. Nenhuma desativação autorizada. Novos elegíveis não são contagem de modelos mestres nem publicados.

Próximo gate: replay raw preso ao hash original e alterações exclusivamente de preço; ensaio CI com rollback de raw/oferta/evidência/projeção, falha injetada e rejeição de preço divergente. CI ainda não comprovado para esta alteração. Nova auditoria estrita deve separar candidatos prontos dos que precisam revisão. Não houve alteração de dados reais, de produção ou preview.
