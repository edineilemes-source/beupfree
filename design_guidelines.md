# UpPulse — diretrizes de design (visual moderno)

Este documento descreve o visual atual da vitrine. Regras de produto e de dados
ficam em `AGENTS.md`, que prevalece em caso de conflito.

## Princípios
1. **Operabilidade primeiro**: o visitante precisa achar, comparar e ir à oferta com poucos toques.
2. **Leve e limpo**: fundo claro (`#F4F7F3`), cards brancos, poucos elementos por card.
3. **Marca forte, cabeçalho enxuto**: faixa verde-escura fina com o logo UpPulse (jogador de basquete) em ~72 px; navegação em barra clara.
4. **Honestidade**: nunca inventar desconto, nota de preço ou economia. A economia exibida é a diferença entre os dois preços reais da oferta.
5. **Só calçados esportivos** (ver `AGENTS.md`). Mostrar o nome da loja/fornecedor quando a identidade não estiver comprovada.

## Card de produto (`client/src/components/ProductCard.tsx`)
- Imagem com `loading="lazy"` e texto alternativo `marca + nome`.
- Selo de desconto em pílula vermelha, só quando há preço original maior que o atual.
- Preço grande em formato brasileiro (`R$ 179,90`), preço antigo riscado, linha "Você economiza".
- Uma ação principal ("Ver oferta"), coração de favoritos, frete grátis e nota quando existirem.
- Mantém todos os `data-testid` usados pelos testes e2e.

## Cores
- Primária (ação): verde `hsl(145 70% 35%)`. Desconto: vermelho. Fundo da página: `#F4F7F3`.
- Superfícies escuras ficam restritas ao cabeçalho (`DARK` em `client/src/lib/brand.ts`).

## Desempenho
- Telas internas (curadoria, homologação, compiladores) carregam sob demanda (`React.lazy`).
- Logos em PNG redimensionados (2x do tamanho exibido).
