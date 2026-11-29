const activityReconciliation = (() => {
  const invoiceKey = invoice => JSON.stringify([invoice.issueId, invoice.sourceId]);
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

  function assignInvoices(rows) {
    // Anchor the invoice in the earliest linked actual before applying any display filters.
    const anchors = new Map();
    for (const row of rows) {
      if (row.kind !== 'act') continue;
      for (const invoice of row.invoices) {
        if (invoice.amount == null) continue;
        const key = invoiceKey(invoice), previous = anchors.get(key);
        if (!previous || row.date < previous.date || (row.date === previous.date && row.uid < previous.uid)) {
          anchors.set(key, row);
        }
      }
    }
    return rows.map(row => ({
      ...row,
      invoices: row.invoices.map(invoice => {
        const anchor = anchors.get(invoiceKey(invoice));
        return { ...invoice, adoptedOn: anchor?.date ?? null, counted: anchor === row };
      })
    }));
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
        if (invoice.counted) adopted.set(invoiceKey(invoice), invoice.amount);
      }
    }
    return {
      payrollAllocationYen: sumYen(payroll), incrementToPayrollYen: 0,
      invoiceYen: sumYen([...adopted.values()]), invoiceCount: adopted.size
    };
  }

  return { index, assignInvoices, summarize };
})();
