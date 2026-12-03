export const unclassifiedCrateProduct = 'Por identificar';

export type CrateProductBalance = {
  productId: string | null;
  productName: string;
  balance: number;
};

export function describeCrateBalance(balance: number) {
  const quantity = Math.abs(balance).toLocaleString('es-CO');
  if (balance < 0) return `${quantity} a favor`;
  return balance > 0 ? `${quantity} pendientes` : 'Al día';
}
