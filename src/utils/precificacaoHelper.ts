export type ModoArredondamentoPreco = 'exato' | 'inteiro' | 'multiplo5';

/**
 * Calcula o percentual de desconto efetivo de um serviço com base no Preço Base (valorPadrao)
 * e no Preço Filiado (valorFiliado).
 */
export function calcularDescontoPercentual(valorPadrao: number, valorFiliado?: number): number {
  const base = Number(valorPadrao) || 0;
  if (base <= 0) return 0;

  const filiado =
    valorFiliado !== undefined && valorFiliado !== null && Number(valorFiliado) > 0
      ? Number(valorFiliado)
      : base;

  if (filiado >= base) return 0;

  const pct = ((base - filiado) / base) * 100;
  return Number(Math.max(0, Math.min(100, pct)).toFixed(2));
}

/**
 * Calcula o Preço Filiado final aplicando o percentual de desconto sobre o Preço Base.
 */
export function calcularValorFiliadoPorPercentual(
  valorPadrao: number,
  percentual: number,
  arredondamento: ModoArredondamentoPreco = 'exato'
): number {
  const base = Math.max(0, Number(valorPadrao) || 0);
  const pct = Math.max(0, Math.min(100, Number(percentual) || 0));
  const bruto = base * (1 - pct / 100);

  if (arredondamento === 'inteiro') {
    return Math.round(bruto);
  }
  if (arredondamento === 'multiplo5') {
    return Math.round(bruto / 5) * 5;
  }
  return Number(bruto.toFixed(2));
}

/**
 * Formata o percentual para exibição limpa (ex: "10%", "12%", "12,5%").
 */
export function formatarPercentualDesconto(percentual: number): string {
  const pct = Math.max(0, Number(percentual) || 0);
  if (pct <= 0.04) return '0%';
  const arredondado = Math.round(pct);
  if (Math.abs(pct - arredondado) < 0.06) {
    return `${arredondado}%`;
  }
  return `${pct.toFixed(1).replace('.', ',')}%`;
}
