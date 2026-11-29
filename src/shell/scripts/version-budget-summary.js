function versionBudgetSummary(versionId, versions, forecast, approval, payments) {
  const root = forecast(versionId);
  if (!root) return null;
  const rootApproval = approval(versionId);
  const children = budgetModel.versionChildren(versions).get(versionId) ?? [];
  const netByCard = new Map();
  function add(cardId, amount) {
    if (cardId == null || amount == null) return;
    netByCard.set(cardId, (netByCard.get(cardId) ?? 0n) + BigInt(amount));
  }
  for (const payment of payments ?? []) {
    if (payment.allocations === undefined) add(payment.cardId, payment.actual?.amount);
    for (const stage of payment.allocations ?? []) {
      const { active, amounts } = paymentAllocation.balance(stage);
      if (active) stage.lines.forEach((line, index) => add(line.cardId, amounts[index]));
    }
  }
  function jsonAmount(amount) {
    return amount <= BigInt(Number.MAX_SAFE_INTEGER) && amount >= BigInt(Number.MIN_SAFE_INTEGER)
      ? Number(amount) : String(amount);
  }
  function metrics(current, approved, direct = false) {
    const field = direct ? 'directAmount' : 'totalAmount';
    const details = current.details.filter(({ card }) => !direct || card.versionId === current.version.id);
    const actual = payments == null ? null : details.reduce((sum, { card }) => sum + (netByCard.get(card.id) ?? 0n), 0n);
    const amount = current[field];
    return {
      version: current.version, approved: approved?.[field] ?? null, forecast: amount,
      recorded: current.recorded, actual: actual == null ? null : jsonAmount(actual),
      remaining: actual == null || amount == null ? null : jsonAmount(BigInt(amount) - actual)
    };
  }
  return {
    total: metrics(root, rootApproval), direct: metrics(root, rootApproval, true),
    children: children.map(version => metrics(forecast(version.id), approval(version.id))),
    details: root.details
  };
}
