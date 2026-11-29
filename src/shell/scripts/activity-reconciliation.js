const activityReconciliation = (() => {
  const sumYen = values => {
    if (!values.length) return null;
    const total = values.reduce((sum, value) => sum + BigInt(value), 0n);
    return total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : String(total);
  };

  function index(entries, payments, readInvoices) {
    const entriesById = new Map(entries.map(entry => [entry.uid, entry]));
    const linksByActivity = new Map();
    for (const payment of payments ?? []) {
      if (!payment.activityLinks?.length) continue;
      const displayed = new Map(readInvoices(payment.issueId).map(invoice => [invoice.sourceId, invoice]));
      for (const link of payment.activityLinks) {
        if (!linksByActivity.has(link.activityUid)) linksByActivity.set(link.activityUid, []);
        linksByActivity.get(link.activityUid).push({ ...link, invoice: displayed.get(link.sourceId) });
      }
    }
    return (entry, projectId) => {
      const links = [], visited = new Set();
      for (let uid = entry.uid; uid && !visited.has(uid);) {
        visited.add(uid);
        const current = entriesById.get(uid);
        if (current && current.user !== entry.user) break;
        links.push(...(linksByActivity.get(uid) ?? []).filter(link => link.projectId === projectId && link.activityUser === entry.user));
        uid = current?.sourceUid;
      }
      const invoices = links.flatMap(({ invoice }) => invoice?.projectId === projectId ? [invoice] : []);
      return { basis: links.length ? 'invoice' : 'payroll', invoices };
    };
  }

  function summarize(details) {
    const payroll = [], adopted = new Map();
    for (const row of details) {
      if (row.kind !== 'act') continue;
      if (row.basis !== 'invoice') {
        if (row.yen != null) payroll.push(row.yen);
        continue;
      }
      for (const invoice of row.invoices) {
        if (invoice.amount != null) adopted.set(JSON.stringify([invoice.issueId, invoice.sourceId]), invoice.amount);
      }
    }
    return {
      payrollAllocationYen: sumYen(payroll), incrementToPayrollYen: 0,
      invoiceYen: sumYen([...adopted.values()]), invoiceCount: adopted.size
    };
  }

  return { index, summarize };
})();
