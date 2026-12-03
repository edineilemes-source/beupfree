# UpPulse — lançamento piloto comercial (03/12/2026)
Base: dee1b845d7338e3b377b10ed7bd0390da622736f, branch homolog/uppulse-consolidado-20261201. Prioridade do proprietário: parceiros, usabilidade e testes de mercado. Não exigir cobertura universal do compilador para lançamento; usar critérios comerciais verificáveis, preservar V3.4 em homologação e não autorizar fusão automática. 
## Prospecção AWIN
Perfis públicos (aprovação da conta, termos e feedId não verificados):
| Parceiro | Merchant | Perfil |
|---|---:|---|
| Centauro | 17806 | https://ui.awin.com/merchant-profile/17806 |
| Nike | 17652 | https://ui.awin.com/merchant-profile/17652 |
| Adidas | 79926 | https://ui.awin.com/merchant-profile/79926 |
| Asics | 23659 | https://ui.awin.com/merchant-profile/23659 |
| Mizuno | 51271 | https://ui.awin.com/merchant-profile/51271 |
| Under Armour | 18864 | https://ui.awin.com/merchant-profile/18864 |
| On | 124266 | https://ui.awin.com/merchant-profile/124266 |
Netshoes em fase posterior: https://www.netshoes.com.br/sub/afiliados e https://www.lomadee.com.br/pt-br/marcas/netshoes. Não assumir integração AWIN.
## Usabilidade
Nesta alteração: catálogo inclui preço regular no título; retry em falhas, limpar pesquisa/filtros quando vazio, status carregando, desabilitar CTA comercial sem URL HTTP(S) válida no card e destaque. Teste unitário de URL; não prova destino, disponibilidade, afiliação ou rastreamento. CI pendente. Preservar recursos e Ficha Inteligente congelada.
## Gates de piloto
1. UI 5015: pesquisa por marca/modelo/tamanho, filtros e organizador, mobile 360/390/768, desktop, links, imagens, preço regular e descontos, falhas de API e ausência de resultados. Sem lançamento sem smoke real.
2. Aprovação de parceiro e feed autorizado; homologar Curadoria 5013 com novo parceiro pelo fluxo genérico, backup e idempotência, regras 37/21 e quarentena. A 5015 é read-only; não ligar autopublicação nela. Confirmar se a implementação comercial respeita a política 37/21 antes de divulgar.
3. Hostinger Business suporta Node.js conforme plano; PostgreSQL exige destino externo compatível ou VPS. Referências: https://www.hostinger.com/br/support/como-implantar-aplicativos-criados-com-codex-na-hostinger/ e https://www.hostinger.com/br/support/1583659-a-hospedagem-suporta-o-postgresql-no-hostinger/. Confirmar plano real, persistência, SSL, backup restaurável, credenciais no painel, segurança de admin e domínio. Não usar Codespaces como produção.
4. Lançar beta restrito somente após autorização de deploy, validar links afiliados e atualização de preços/estoque, privacidade e divulgação transparente de comissão. Medir pesquisa sem resultado, tempo de carregamento, cliques válidos por loja, conversão quando relatada pela rede; testar com 10–20 pessoas antes de mídia paga. Sem rastreamento pessoal desnecessário.
5. Não alterar dados, preço, Master, ofertas, deploy, merge ou contratação nesta etapa. Status PENDING_HOMOLOGATION.

## 03/12/2026 — preparação da entrada de novo parceiro e aprendizagem contínua
V3.6 SHA 006d399cb83fb4e0271235e8c3338ae6c1094218 CI 47143619017 SUCCESS. Stop #174 ainda sem resposta; não enviar PREVIEW concorrente. Próximo incremento mantém versão do compilador, adiciona descoberta automática gratuita de fontes: links diretos AWIN em domínios oficiais explicitamente selecionados (10 marcas), consulta de pesquisa direcionada, deduplicação e limite de 3 links por expressão, sem parâmetros ou fragmentos; cada pista continua AWAITING_SOURCE_REVIEW, não é evidência confirmada. Mesma coleta na Curadoria e auditoria integral. Relatório privado recebe sufixo de versão do compilador e do esquema de pesquisa para impedir leitura de relatório obsoleto do mesmo feed; preserva arquivos antigos. Interface administrativa mostra links e pesquisa. Nenhuma chamada externa, nenhum custo de API, nenhuma alteração de Ficha Inteligente, banco ou publicação. A busca externa automatizada e aprovação de conhecimento continuam pendentes; não confundir descoberta de pistas com pesquisa validada. CI pendente. Para piloto comercial, homologar arquivo original de parceiro AWIN autorizado não cadastrado na Curadoria 5013; confirmar clone, autorização e job completo, preservar outras lojas. Não criar missão por parceiro nem exigir conclusão de 3260 expressões.
