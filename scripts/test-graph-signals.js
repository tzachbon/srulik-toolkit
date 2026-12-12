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
};
