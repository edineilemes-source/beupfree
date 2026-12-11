# Rakuten — Netshoes, etapa 1 (11/12/2026)

Fonte TXT gzip conforme Appendix A/B/D oficial:
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/8191594256013-Product-Catalog-Appendix-A-File-Field-Definitions
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/8191697930509-Product-Catalog-Appendix-B-Attribute-File-Class-Definitions
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/8192065921293-Product-Catalog-Appendix-D-Sample-Records
- https://pubhelp.rakutenadvertising.com/hc/en-us/articles/11258487715981-Product-Catalog-Data-Feed-Implementation-Guidelines

Evidência do diagnóstico inicial fornecido pelo operador: MID 43984, 1.149.151 linhas e trailer concordante, 1.144.967 interpretadas com 38 colunas, 4.184 erros de aspas. Nenhum dado comercial persistido. O formato de timestamp observado é ambíguo frente à especificação; preservá-lo literalmente até confirmar configuração regional. Não confundir registros/variantes com modelos.

Adaptador TXT read-only: gzip/UTF-8 e limites, HDR/TRl e contagem, quarentena de linhas ambíguas, hash de fonte, namespace Rakuten/MID/SID/ID/SKU. Usa taxonomia, política 37 marcas e compilador V3 comuns; preço normal quando sale ausente; sem inferir GTIN, cor ou tamanho pelo SKU. Classe 60 preserva tamanho declarado sem converter sistema. Link de tracking exige HTTPS, host/path e MID coerentes; demais hosts entram em revisão até evidência real. Candidato não é aprovação/publicação. Relatório agregado não inclui títulos, URLs, dados do afiliado ou senhas além do identificador de canal informado. Nenhuma API, banco, job, Curadoria UI ou porta alterados.

`npm run rakuten:audit -- /caminho/MID_SID_mp.txt.gz MID SID`

Delta 39 campos I/U/D apenas inspeção. Nunca aplicar delta anterior à base completa, nunca concluir desativação de ausências por delta parcial. Para próxima etapa: auditoria real, confirmar datas, links, campos de tamanho e duplicidade; adaptador de persistência multirrede separado da identidade AWIN, pré-produção, reconciliação, autorização e gate transacional. Sem publicação.
