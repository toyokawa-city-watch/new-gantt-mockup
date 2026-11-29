function meetingSamples(reimport = false) {
  const people = ['山田 太郎', '佐藤 花子', '岡田 航'];
  const series = '庁舎改修・定例';
  const first = { occurrence: 'renovation-2026-11-10', date: '2026-11-10',
    start: reimport ? 555 : 540, end: reimport ? 615 : 600 };
  const next = { occurrence: 'renovation-2026-11-17', date: '2026-11-17', start: 540, end: 600 };
  const rows = [first, next].flatMap(occasion => people.map((participant, index) => ({
    series, ...occasion, projectId: 1, title: '庁舎改修 定例会議', participant,
    sourceId: occasion.occurrence + '-mailbox-' + index + (reimport ? '-updated' : '')
  })));
  rows.push({ ...first, series, occurrence: '', sourceId: 'meeting-without-occurrence', projectId: 1,
    title: '庁舎改修 定例会議', participant: people[0] });
  return rows;
}
