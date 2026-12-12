// Graph contract: every kind falls back to general and reasoning scores from either source. All data is local fakes.
'use strict';
const { assert, mod, cands, data } = require('./graph-fixtures.js');

module.exports = {
  // a model scored only by an AA reasoning benchmark still gets a score for an unrelated kind
  C52() {
    const { pick } = mod('pick.js'); const d = data();
    const noIndex = { ...d, arena: {}, aa: d.aa.map(m => ({ ...m, intelligence_index: null })) };
    const only = field => ({ ...noIndex, aa: noIndex.aa.map(m => ({ ...m, benchmarks: { [field]: m.benchmarks.humanitys_last_exam } })) });
    assert.equal(pick({ kind: 'ui-ux' }, cands, only('critpt')).reason.signal, 'aa.critpt', 'critpt alone scores ui-ux');
    assert.equal(pick({ kind: 'writing' }, cands, only('long_context_reasoning')).reason.signal, 'aa.long_context_reasoning', 'long_context_reasoning alone scores writing');
  },
  // a model AA scores only on a benchmark's newer version still gets that kind's own signal
  C53() {
    const { pick } = mod('pick.js'); const d = data();
    const only = field => ({ ...d, arena: {}, aa: d.aa.map(m => ({ ...m, intelligence_index: null, benchmarks: { [field]: m.benchmarks.terminal_bench_4_0 } })) });
    assert.equal(pick({ kind: 'code-review' }, cands, only('terminal_bench_4_1')).reason.signal, 'aa.terminal_bench_4_1');
    assert.equal(pick({ kind: 'reasoning' }, cands, only('hle_diamond')).reason.signal, 'aa.hle_diamond');
    assert.equal(pick({ kind: 'writing' }, cands, only('briefcase_elo')).reason.signal, 'aa.briefcase_elo');
    assert.equal(pick({ kind: 'ui-ux' }, cands, only('critpt_agentic_hard')).reason.signal, 'aa.critpt_agentic_hard');
  },
};
