function createBudgetReservationSamples(state, { addTasks = false } = {}) {
  const year = 2027;
  const closedUntil = '2027-10';
  const yen = amount => amount == null ? null : amount * 10000;
  const department = name => {
    const local = name === 'システムG' ? '管財課' : '営繕課';
    return state?.people?.some(person => person.dept === local) ? local : name;
  };
  const cards = [
    {"id":"B-101","dept":"システムG","cat":"capex","acct":"固定資産投資","sub":"ソフトウェア","obicAct":800,"obicNote":"OBIC実績と一致（第1期開発検収 800万円）"},
    {"id":"B-103","dept":"システムG","cat":"capex","acct":"固定資産投資","sub":"機械装置","obicAct":500,"obicNote":"OBIC実績と一致（サーバ機器一式 500万円）"},
    {"id":"B-105","dept":"システムG","cat":"capex","acct":"固定資産投資","sub":"建物附属設備","obicAct":0,"obicNote":"OBIC実績と一致（12月検収予定）"},
    {"id":"B-104","dept":"システムG","cat":"opex","acct":"通信費","sub":"通信費","obicAct":1143,"obicNote":"OBIC側で10月臨時回線費用 +2万円が先行計上済"},
    {"id":"B-106","dept":"システムG","cat":"opex","acct":"業務委託費","sub":"クラウド移行・運用委託","obicAct":200,"obicNote":"OBIC実績と一致（準委任7〜10月 200万円）"},
    {"id":"B-201","dept":"設備部","cat":"capex","acct":"固定資産投資","sub":"通信設備","obicAct":420,"obicNote":"OBIC実績と一致（光伝送機器 420万円）"},
    {"id":"B-202","dept":"設備部","cat":"opex","acct":"業務委託費","sub":"保守委託","obicAct":210,"obicNote":"OBIC実績と一致（4〜10月定例保守 210万円）"},
  ].map(card => ({ ...card, year, dept: department(card.dept), obicAct: yen(card.obicAct) }));
  const items = [
    {"id":"I-014","dept":"システムG","cat":"capex","name":"基幹システム更新","apprId":"D-120","apprAmount":2800,"multiYearTotal":4500,"period":"2026-10〜2028-03（複数年度）","state":"実施中"},
    {"id":"I-015","dept":"システムG","cat":"capex","name":"顧客管理システム刷新","apprId":"","apprAmount":0,"multiYearTotal":0,"period":"2027-10〜2028-03","state":"計画"},
    {"id":"I-016","dept":"システムG","cat":"opex","name":"クラウド基盤移行施策","apprId":"D-155","apprAmount":650,"multiYearTotal":650,"period":"2027-07〜2028-03","state":"実施中"},
    {"id":"I-021","dept":"設備部","cat":"capex","name":"光伝送設備更新","apprId":"D-201","apprAmount":450,"multiYearTotal":450,"period":"2027-04〜2028-03","state":"実施中"},
  ].map(item => ({ ...item, year, permanentId: item.id, dept: department(item.dept),
    apprAmount: yen(item.apprAmount), multiYearTotal: yen(item.multiYearTotal) }));
  const lines = [
    {"id":"L-141","cardId":"B-101","itemId":"I-014","name":"基幹SW開発（1期・2期）","basis":"開発委託一式（1期1,000＋2期1,000）","mode":"A:厳密","undecBud":0,"bud":[0,0,0,1000,0,0,0,0,0,1000,0,0],"adj":200,"adjNote":"L-142より件名内流用 +200万","frame":1900},
    {"id":"L-142","cardId":"B-103","itemId":"I-014","name":"基幹サーバ機器一式","basis":"サーバ4台×200万円","mode":"A:厳密","undecBud":0,"bud":[0,0,0,800,0,0,0,0,0,0,0,0],"adj":-200,"adjNote":"L-141へ件名内流用 -200万","frame":750},
    {"id":"L-143","cardId":"B-105","itemId":"I-014","name":"電源・ラック設備工事","basis":"工事見積一式","mode":"A:厳密","undecBud":0,"bud":[0,0,0,0,0,0,0,0,200,0,0,0],"adj":0,"adjNote":"","frame":150},
    {"id":"L-151","cardId":"B-101","itemId":"I-015","name":"次期CRM開発一式","basis":"外部委託概算","mode":"A:厳密","undecBud":0,"bud":[0,0,0,0,0,0,0,0,0,0,2000,0],"adj":0,"adjNote":"","frame":0},
    {"id":"L-211","cardId":"B-201","itemId":"I-021","name":"光伝送機器更新一式","basis":"伝送装置＋中継器","mode":"A:厳密","undecBud":0,"bud":[0,0,0,500,0,0,0,0,0,0,0,0],"adj":0,"adjNote":"","frame":450},
    {"id":"L-161","cardId":"B-106","itemId":"I-016","name":"移行設計・構築委託（準委任）","basis":"準委任 月50〜60万×9か月","mode":"A:厳密","undecBud":0,"bud":[0,0,0,50,50,50,50,60,60,60,60,60],"adj":0,"adjNote":"","frame":500},
    {"id":"L-162","cardId":"B-104","itemId":"I-016","name":"クラウド専用閉域回線（移行）","basis":"移行期間の専用回線","mode":"B:定例","undecBud":0,"bud":[0,0,0,18,18,17,17,16,16,16,16,16],"adj":0,"adjNote":"","frame":150},
    {"id":"L-104A","cardId":"B-104","itemId":"","name":"お客様向け通信費","basis":"月額120万円×12か月","mode":"C:定常束ね","undecBud":0,"bud":[120,120,120,120,120,120,120,120,120,120,120,120],"adj":0,"adjNote":"","frame":0},
    {"id":"L-104B","cardId":"B-104","itemId":"","name":"社外向け通信費","basis":"月額30万円×12か月","mode":"C:定常束ね","undecBud":0,"bud":[30,30,30,30,30,30,30,30,30,30,30,30],"adj":0,"adjNote":"","frame":0},
    {"id":"L-104C","cardId":"B-104","itemId":"","name":"その他通信費","basis":"月額5万円×12か月＋予備20","mode":"C:定常束ね","undecBud":20,"bud":[5,5,5,5,5,5,5,5,5,5,5,5],"adj":0,"adjNote":"","frame":0},
    {"id":"L-202A","cardId":"B-202","itemId":"","name":"定例設備保守委託","basis":"月額30万円×12か月","mode":"B:定例","undecBud":0,"bud":[30,30,30,30,30,30,30,30,30,30,30,30],"adj":0,"adjNote":"","frame":360},
  ].map(line => ({ ...line, bud: line.bud.map(yen), mode: line.mode[0],
    undecBud: yen(line.undecBud), adj: yen(line.adj), frame: yen(line.frame),
    projectId: line.cardId.startsWith('B-2') ? 5 : line.cardId === 'B-104' && !line.itemId ? 4 : 1 }));
  const tasks = new Map();
  const fiscalMonths = budgetReservations.months(year);
  const executions = [
    {"id":"E-001","lineId":"L-141","name":"第1期開発検収","vendor":"アルファシステムズ","pm":"2027-07","pa":800,"am":"2027-07","aa":800,"memo":"執行決裁#803 納期07月","task":"#804 一括検収"},
    {"id":"E-002","lineId":"L-141","name":"第2期開発検収（増額見込）","vendor":"アルファシステムズ","pm":"2028-01","pa":1400,"am":"","aa":null,"memo":"要件追加+200万見込","task":"#815 第2期検収"},
    {"id":"E-003","lineId":"L-142","name":"サーバ機器一括検収","vendor":"ベータ電機","pm":"2027-07","pa":500,"am":"2027-07","aa":500,"memo":"値引着地 -300万","task":"#804 一括検収"},
    {"id":"E-004","lineId":"L-143","name":"電源・ラック設備工事","vendor":"ガンマ電設","pm":"2027-12","pa":200,"am":"","aa":null,"memo":"執行決裁済 納期12月","task":"#816 工事検収"},
    {"id":"E-005","lineId":"L-151","name":"次期CRM開発（実施決裁前）","vendor":"アルファシステムズ","pm":"2028-02","pa":1950,"am":"","aa":null,"memo":"実施決裁準備中","task":""},
    {"id":"E-018","lineId":"L-161","name":"移行設計・構築（7〜10月実績）","vendor":"クラウドパートナーズ","pm":"2027-07","pa":200,"am":"2027-07","aa":200,"spreadJulOct":true,"memo":"準委任稼働実績確定","task":"#830 準委任検収"},
    {"id":"E-019","lineId":"L-161","name":"移行設計・構築（11〜3月予定）","vendor":"クラウドパートナーズ","pm":"2027-11","pa":260,"am":"","aa":null,"spreadH2Rem":true,"memo":"工数圧縮により-40万見込","task":"#831 移行検収"},
    {"id":"E-020","lineId":"L-162","name":"専用閉域回線（7〜10月実績）","vendor":"東西テレコム","pm":"2027-07","pa":70,"am":"2027-07","aa":70,"spreadJulOct":true,"memo":"月次確認タスク完了で一括確定","task":"#821 10月度通信費確認"},
    {"id":"E-021","lineId":"L-162","name":"専用閉域回線（11〜3月予定）","vendor":"東西テレコム","pm":"2027-11","pa":80,"am":"","aa":null,"spreadH2Rem":true,"memo":"月額16万×5か月","task":"#822 11月度通信費確認"},
    {"id":"E-006","lineId":"L-211","name":"光伝送機器一括検収","vendor":"ベータ電機","pm":"2027-07","pa":420,"am":"2027-07","aa":420,"memo":"","task":"#811 機器検収"},
    {"id":"E-007","lineId":"L-211","name":"追加中継器（超過見込）","vendor":"ベータ電機","pm":"2028-02","pa":100,"am":"","aa":null,"memo":"予算明細側の補正要検討","task":""},
    {"id":"E-008","lineId":"L-104A","name":"お客様向け通信費（4〜10月実績）","vendor":"東西テレコム","pm":"2027-04","pa":840,"am":"2027-04","aa":840,"spreadAprOct":true,"memo":"月次確認タスク完了で一括確定","task":"#821 10月度通信費確認"},
    {"id":"E-009","lineId":"L-104A","name":"お客様向け通信費（11〜3月予定）","vendor":"東西テレコム","pm":"2027-11","pa":600,"am":"","aa":null,"spreadH2Rem":true,"memo":"予算同額みなし","task":"#822 11月度通信費確認"},
    {"id":"E-010","lineId":"L-104B","name":"社外向け通信費（4〜10月実績）","vendor":"東西テレコム","pm":"2027-04","pa":210,"am":"2027-04","aa":196,"spreadAprOct":true,"memo":"月額28万実績（タスク完了確定）","task":"#821 10月度通信費確認"},
    {"id":"E-011","lineId":"L-104B","name":"社外向け通信費（11〜3月予定）","vendor":"東西テレコム","pm":"2027-11","pa":150,"am":"","aa":null,"spreadH2Rem":true,"memo":"予算同額みなし","task":"#822 11月度通信費確認"},
    {"id":"E-012","lineId":"L-104C","name":"その他通信費（4〜10月実績）","vendor":"東西テレコム","pm":"2027-04","pa":35,"am":"2027-04","aa":35,"spreadAprOct":true,"memo":"月額5万×7か月（タスク完了確定）","task":"#821 10月度通信費確認"},
    {"id":"E-013","lineId":"L-104C","name":"その他通信費（11〜3月予定）","vendor":"東西テレコム","pm":"2027-11","pa":25,"am":"","aa":null,"spreadH2Rem":true,"memo":"","task":"#822 11月度通信費確認"},
    {"id":"E-014","lineId":"L-104C","name":"臨時回線増設（月未定）","vendor":"東西テレコム","pm":"","pa":15,"am":"","aa":null,"memo":"時期調整中（予定のみ）","task":""},
    {"id":"E-015","lineId":"L-202A","name":"定例保守（4〜10月実績）","vendor":"ガンマ電設","pm":"2027-04","pa":210,"am":"2027-04","aa":210,"spreadAprOct":true,"matched":true,"memo":"D-202 執行決裁","task":"#814 保守確認"},
    {"id":"E-016","lineId":"L-202A","name":"定例保守（11〜3月予定）","vendor":"ガンマ電設","pm":"2027-11","pa":150,"am":"","aa":null,"spreadH2Rem":true,"matched":true,"memo":"D-202 執行決裁","task":"#818 保守確認"},
    {"id":"E-017","lineId":"L-202A","name":"下期追加保守（決裁外）","vendor":"ガンマ電設","pm":"2028-02","pa":15,"am":"","aa":null,"matched":false,"memo":"未決裁・追加見込","task":""},
  ].flatMap(({ task, pm, pa, am, aa, spreadAprOct, spreadJulOct, spreadH2Rem, ...row }) => {
    const dates = spreadAprOct ? fiscalMonths.slice(0, 7) : spreadJulOct ? fiscalMonths.slice(3, 7) :
      spreadH2Rem ? fiscalMonths.slice(7) : [pm];
    return dates.map((month, index) => {
      const first = index === 0;
      const sampleTaskId = Number(task.match(/^#(\d+)/)?.[1]);
      const canLink = sampleTaskId && (!spreadH2Rem || first);
      const taskMonth = am && (spreadAprOct || spreadJulOct) ? closedUntil : month;
      const taskId = canLink && taskMonth && addTasks ? sampleTaskId : null;
      if (taskId && !tasks.has(taskId)) {
        const line = lines.find(line => line.id === row.lineId);
        const p = [821, 822].includes(taskId) ? 4 : line.projectId;
        const project = state.projects.find(project => project.id === p);
        if (project && !state.rows.some(issue => issue.id === taskId)) {
          tasks.set(taskId, { id: taskId, p, v: null, subject: task.replace(/^#\d+ /, ''),
            s: taskId === 804 ? taskMonth + '-21' : null, d: taskMonth + '-25', status: am ? '完了' : '進行中', done: am ? 100 : 0,
            who: project.managers[0], requester: project.managers[0], parent: null,
            tracker: '施工・検査', priority: '通常', desc: '予算の執行確認用サンプル' });
        }
      }
      return { ...row, id: first ? row.id : row.id + ':' + month, pm: month, pa: yen(pa) / dates.length,
        am: am ? month : '', aa: aa == null ? null : yen(aa) / dates.length,
        taskId: tasks.has(taskId) ? taskId : null, recurring: lines.some(line => line.id === row.lineId &&
          line.mode === 'B' && row.id !== 'E-017') };
    });
  });
  if (addTasks) state.rows.push(...tasks.values());
  return { year, closedUntil, cards, items, lines, executions, history: [] };
}
