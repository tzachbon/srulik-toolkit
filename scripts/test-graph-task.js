// Graph contract: the bundled task.yaml walks a task with and without Git hosting, then the rest of the plan.
'use strict';
const { assert, readFileSync, join, temp, mod, log } = require('./graph-fixtures.js');
const { drive, events, TASK_YAML } = require('./graph-flow-helpers.js');

// what the orchestrator does in the effort gate: it keeps the highest level reached. Plan-review answers stay raw.
const LEVELS = ['trivial', 'small', 'medium', 'large'];
const effortGate = t => ({ effort: LEVELS[Math.max(.../Levels so far: (.*)\.\n/.exec(t.prompt)[1].split(', ').map(l => LEVELS.indexOf(l)))], notes: `gate-notes-${t.round}` });

module.exports = {
  // the bundled task graph walks a task with and without Git hosting
  C48() {
    const { check } = mod('spec.js'); const { status } = mod('run.js');
    const spec = check(mod('yaml.js').parse(readFileSync(TASK_YAML, 'utf8')));
    const answers = (hosted, plan, fixes, reviews, opts = {}) => {
      let planRound = 0, fixRound = 0, reviewCall = 0;
      return t => {
        switch (t.node) {
          case 'size': { const effort = opts.effort ?? 'large'; return { effort, grill: effort === 'medium' || effort === 'large', budget: 60, notes: 't' }; }
          case 'research': return { notes: 'n' };
          case 'grill': return { answers: 'a' };
          case 'reresearch': return { ready: true, effort: opts.regrilled ?? opts.effort ?? 'large', questions: [], notes: 'n' };
          case 'draft': return { plan_file: `/p${t.round}` };
          case 'plan-review': { const p = plan[planRound++]; return { ...p, effort: p.effort ?? opts.effort ?? 'large', findings: [], followups: [], hosted }; }
          case 'effort-gate': return effortGate(t);
          case 'approve': return { merge: true };
          case 'design': return { approval: opts.approval ?? 'none needed' };
          case 'issue': return { url: 'u' };
          case 'implement': return { branch: `b-${t.item.id}`, checks: 'ok' };
          case 'integrate': return { base: 'main', branch: 'feat', ok: true };
          case 'audit': return { ok: true, gaps: [] };
          case 'pr': return { number: 7, url: 'u' };
          case 'review': return { findings: reviews(t, reviewCall++) };
          case 'verify': return { confirmed: true, evidence: 'e' };
          case 'post': return { posted: true };
          case 'fix': return fixes[fixRound++];
          case 'babysit': return { state: 'MERGE READY', merge: opts.merge ?? true };
          case 'merge': return { merged: true };
          case 'continue': return opts.cont ?? { done: true };
          case 'recap': return { text: 'r' };
          default: throw new Error(`unexpected node ${t.node}`);
        }
      };
    };
    const dispatched = dir => events(dir, 'dispatch').map(e => e.node);
    // no Git hosting: the hosted-only nodes are skipped, merge too although the owner authorized it
    const local = temp('graph-');
    drive(spec, local, answers(false, [{ clean: true, plan_file: '/p1', tasks: [{ id: 't1' }] }], [{ clean: true, decided: [] }], () => []), { request: 'fix a typo' });
    for (const node of ['issue', 'pr', 'post', 'babysit', 'merge']) assert.ok(!dispatched(local).includes(node), `${node} is skipped without hosting`);
    assert.deepEqual(events(local, 'skipped').map(e => e.node).sort(), ['babysit', 'issue', 'merge', 'post', 'pr']);
    assert.ok(dispatched(local).includes('recap'));
    assert.ok(dispatched(local).includes('continue'), 'continue still settles the run without a merge');
    assert.equal(status(spec, local).state, 'done');
    // hosted: two plan rounds, ordered implementation, two review rounds, merge after babysit
    const hosted = temp('graph-');
    drive(spec, hosted, answers(true,
      [{ clean: false, plan_file: '/p1', tasks: [{ id: 'old' }] }, { clean: true, plan_file: '/p2', tasks: [{ id: 't1' }, { id: 't2', after: ['t1'] }] }],
      [{ clean: false, decided: ['found x'] }, { clean: true, decided: ['found x'] }],
      (t, n) => (t.round === 1 && t.item === 'bugs' ? [{ title: 'x' }] : [])), { request: 'a feature' });
    const lines = log(hosted);
    const draft2 = lines.find(e => e.type === 'dispatch' && e.node === 'draft' && e.round === 2);
    assert.ok(draft2, 'the plan loop ran twice');
    assert.deepEqual(lines.filter(e => e.type === 'admit' && e.node === 'implement').at(-1).items.map(i => i.item.id), ['t1', 't2'], 'implementation uses the reviewed plan');
    assert.equal(lines.filter(e => e.type === 'dispatch' && e.node === 'post').length, 2, 'one post per review round');
    const at = pred => lines.findIndex(pred);
    assert.ok(at(e => e.type === 'dispatch' && e.node === 'implement' && e.index === 1) > at(e => e.type === 'result' && e.node === 'implement' && e.index === 0), 't2 waits for t1');
    assert.ok(at(e => e.type === 'dispatch' && e.node === 'merge') > at(e => e.type === 'result' && e.node === 'babysit'), 'merge waits for babysit');
    assert.ok(at(e => e.type === 'dispatch' && e.node === 'recap') > at(e => e.type === 'result' && e.node === 'continue'), 'recap waits for the rest of the plan');
    assert.equal(status(spec, hosted).state, 'done');
    // no merge authority: merge and continue are skipped, and recap still runs
    const one = [{ clean: true, plan_file: '/p1', tasks: [{ id: 't1' }] }];
    const unmerged = temp('graph-');
    drive(spec, unmerged, answers(true, one, [{ clean: true, decided: [] }], () => [], { merge: false }), { request: 'r' });
    const cont = log(unmerged).find(e => e.type === 'dispatch' && e.node === 'continue');
    assert.ok(cont, 'continue runs and reports done when no merge ran');
    assert.ok(dispatched(unmerged).includes('recap'));
    // an unfinished plan never reaches recap: continue stays open, or a final failure blocks the run
    const { next: nextTask, done: record } = mod('run.js');
    const open = temp('graph-');
    const answer = answers(true, one, [{ clean: true, decided: [] }], () => []);
    for (let guard = 0; guard < 300; guard++) {
      const tasks = nextTask(spec, open, { request: 'r' }).filter(x => x.node !== 'continue');
      if (!tasks.length) break;
      for (const x of tasks) record(spec, open, { node: x.node, index: x.index, round: x.round, attempt: x.attempt, output: answer(x), model: 'fake' });
    }
    assert.ok(!dispatched(open).includes('recap'), 'recap waits while continue is open');
    const resumed = nextTask(spec, open, { request: 'r' });
    assert.deepEqual(resumed.map(x => [x.node, x.resumed]), [['continue', true]], 'continue comes back from next until recorded');
    assert.match(resumed[0].prompt, /in the plan's dependency order/);
    record(spec, open, { node: 'continue', index: 0, round: resumed[0].round, attempt: resumed[0].attempt, failed: true, final: true, reason: 'prd: Harness approval' });
    assert.equal(events(open, 'blocked').find(e => e.node === 'recap')?.cause !== undefined, true, 'a blocked plan blocks recap');
    assert.notEqual(status(spec, open).state, 'done');
    // prompts carry the previous round: the reviewed plan file and the decided findings
    const { next } = mod('run.js');
    const probe = temp('graph-');
    let seen = {};
    drive(spec, probe, (() => { const a = answers(true,
      [{ clean: false, plan_file: '/p1', tasks: [{ id: 't1' }] }, { clean: true, plan_file: '/p2', tasks: [{ id: 't1' }] }],
      [{ clean: false, decided: ['found x'] }, { clean: true, decided: ['found x'] }], () => []);
      return t => { if (t.round === 2) seen[t.node] = t.prompt; return a(t); }; })(), { request: 'r' });
    assert.match(seen.draft, /\/p1/, 'the second draft sees the reviewed plan file');
    assert.match(seen.review, /found x/, 'the second review round sees decided findings');
    void next;
    // below medium effort, research and the grill loop are skipped, which exits as skipped, and still reaches the PR and recap
    const small = temp('graph-');
    drive(spec, small, answers(true, one, [{ clean: true, decided: [] }], () => [], { effort: 'small' }), { request: 'fix a small bug' });
    assert.deepEqual(events(small, 'skipped').map(e => e.node).sort(), ['grill', 'reresearch', 'research']);
    assert.equal(events(small, 'loop-exit').find(e => e.loop === 'grill-rounds')?.reason, 'skipped');
    for (const node of ['draft', 'implement', 'pr', 'recap']) assert.ok(dispatched(small).includes(node), `${node} runs at small effort`);
    assert.equal(status(spec, small).state, 'done');
    const replay = temp('graph-'); let draftPrompt, approvePrompt;
    drive(spec, replay, (() => { const a = answers(true, one, [{ clean: true, decided: [] }], () => [], { effort: 'small' });
      return t => { if (t.node === 'draft') draftPrompt = t.prompt; if (t.node === 'approve') approvePrompt = t.prompt; return a(t); }; })(), { request: 'r' });
    assert.match(draftPrompt, /Effort: small, budget 60 minutes\. Write the plan at that level/);
    // approve carries the effort, which decides whether the request already authorizes the merge
    assert.match(approvePrompt, /Effort is small[^]*At trivial or small, the request already authorizes execution and the merge/);
    // the plan loop ends only when a clean review's effort equals the gate's level. A review that raises the level goes back
    // through the gate even when it says clean, and a later lower review can neither end the loop nor undo the raise
    const walkLevels = (effort, levels) => {
      const dir = temp('graph-'); const prompts = {}; const order = []; let n = 0;
      const a = answers(true, [], [{ clean: true, decided: [] }], () => [], { effort });
      drive(spec, dir, t => { const id = `${t.node}.${t.round ?? 1}`; order.push(id); prompts[id] = t;
        return t.node === 'plan-review' ? { clean: true, effort: levels[Math.min(n++, levels.length - 1)], findings: [], followups: [], plan_file: '/p1', hosted: true, tasks: [{ id: 't1' }] } : a(t); }, { request: 'r' });
      return { dir, prompts, order, exit: events(dir, 'loop-exit').find(e => e.loop === 'plan-rounds') };
    };
    for (const levels of [['large', 'large'], ['large', 'small', 'large'], ['medium', 'large', 'large']]) {
      const { dir, prompts, order, exit } = walkLevels('small', levels);
      assert.deepEqual([exit.reason, exit.round], ['until', levels.length], `${levels}: approval waits until the review agrees with the level reached`);
      assert.ok(order.indexOf('effort-gate.2') > order.indexOf('plan-review.1') && order.indexOf('draft.2') > order.indexOf('effort-gate.2'), `${levels}: the raised level is planned before the next draft`);
      assert.match(prompts['effort-gate.2'].prompt, new RegExp(`Levels so far: small, null, small, ${levels[0]}\\.[^]*run the research and the grill`));
      assert.match(prompts['draft.2'].prompt, new RegExp(`Effort: ${levels[0]}, budget 60`), 'the next draft is written at the raised level');
      assert.match(JSON.stringify(prompts['draft.2'].input), /gate-notes-2/, 'the next draft gets the raised level\'s research and answers');
      assert.match(prompts[`plan-review.${levels.length}`].prompt, /Effort: large\.[^]*never below large\./);
      assert.match(prompts['approve.1'].prompt, /Effort is large/, `${levels}: approval gets the highest level`);
      assert.equal(status(spec, dir).state, 'done');
    }
    // grill rounds that raise a medium task to large hand the raise to the gate, which owes that level its full research
    const regrilled = temp('graph-'); const gates = [];
    drive(spec, regrilled, (() => { const a = answers(true, [{ ...one[0], effort: 'large' }], [{ clean: true, decided: [] }], () => [], { effort: 'medium', regrilled: 'large' });
      return t => { if (['effort-gate', 'draft', 'approve'].includes(t.node)) gates.push(t.prompt); return a(t); }; })(), { request: 'r' });
    assert.match(gates[0], /Levels so far: medium, large, null, null\.[^]*higher than the level already planned for, which is null, or medium when\s+that is null,[^]*run the research and the grill/);
    assert.match(gates[1], /Effort: large, budget 60/);
    assert.match(gates[2], /Effort is large/);
    // the gate's own grill can raise the level again: the prompt asks for the level it ends at, and the draft and approval use it
    const again = temp('graph-'); const late = {};
    drive(spec, again, (() => { let n = 0; const a = answers(true, [], [{ clean: true, decided: [] }], () => [], { effort: 'small' });
      return t => { late[`${t.node}.${t.round ?? 1}`] = t.prompt;
        if (t.node === 'effort-gate' && t.round === 2) return { effort: 'large', notes: 'third wave needed' };
        return t.node === 'plan-review' ? { clean: true, effort: ['medium', 'large'][n++], findings: [], followups: [], plan_file: '/p1', hosted: true, tasks: [{ id: 't1' }] } : a(t); }; })(), { request: 'r' });
    assert.match(late['effort-gate.2'], /When this grill raises the level again[^]*do that level's research and grill too and return\s+that level/);
    assert.match(late['draft.2'], /Effort: large, budget 60/);
    assert.match(late['approve.1'], /Effort is large/);
    // a review that never agrees stops the run before approval, whether the level came from sizing or from a review
    for (const [effort, levels] of [['large', ['small']], ['small', ['large', 'small']]]) {
      const { dir, order, exit } = walkLevels(effort, levels);
      assert.equal(exit.reason, 'max_rounds');
      assert.ok(!order.includes('approve.1'), 'no approval without agreement on the level');
      assert.equal(status(spec, dir).state, 'blocked');
    }
    // medium effort keeps research and the grill, and the reresearch prompt carries the two-wave limit
    const medium = temp('graph-'); let rePrompt;
    drive(spec, medium, (() => { const a = answers(true, one, [{ clean: true, decided: [] }], () => [], { effort: 'medium' });
      return t => { if (t.node === 'reresearch') rePrompt = t.prompt; return a(t); }; })(), { request: 'r' });
    for (const node of ['research', 'grill', 'reresearch', 'pr']) assert.ok(dispatched(medium).includes(node), `${node} runs at medium effort`);
    assert.match(rePrompt, /Effort medium: at medium, research only the touched code\. When the gate still fails after the second wave,\s+raise the effort to large/);
  },
  // a generic mechanism's design approval is its own step, so approving the plan and the merge never stands in for it
  C73() {
    const { check } = mod('spec.js'); const { next, done, status } = mod('run.js');
    const raw = () => mod('yaml.js').parse(readFileSync(TASK_YAML, 'utf8'));
    const spec = check(raw());
    // the graph as 1.50.0 shipped it had no design step
    const before = raw(); delete before.nodes.design; for (const n of Object.values(before.nodes)) if (n.needs) n.needs = n.needs.filter(id => id !== 'design');
    before.nodes.implement.agent = before.nodes.implement.agent.replace(/^.*\$\{design\.approval\}.*\n/m, '');
    const old = check(before);
    const answers = { size: { effort: 'small', grill: false, budget: 30, notes: 'n' }, 'effort-gate': { effort: 'small', notes: '' }, draft: { plan_file: '/p' },
      'plan-review': { clean: true, effort: 'small', findings: [], followups: [], plan_file: '/p', hosted: false, tasks: [{ id: 't1' }] }, approve: { merge: true } };
    const step = (graph, dir) => { const tasks = next(graph, dir, { request: 'build a general noise filter' });
      for (const t of tasks) if (answers[t.node]) done(graph, dir, { node: t.node, index: t.index, round: t.round, attempt: t.attempt, output: answers[t.node], model: 'fake' });
      return tasks; };
    for (const [name, start] of [['a new run', spec], ['a run approved on 1.50.0', old]]) {
      const dir = temp('graph-');
      for (let i = 0; i < 20; i++) if (step(start, dir).some(t => t.node === 'approve')) break;
      const [design, ...rest] = step(spec, dir);
      assert.deepEqual([design?.node, design?.taskType, rest.length], ['design', 'parent', 0], `${name}: the owner approves the design before any implementation`);
      assert.match(design.prompt, /the owner's explicit approval of\s+that design/);
      done(spec, dir, { node: 'design', index: 0, attempt: design.attempt, output: { approval: 'owner approved: drops sender X only' }, model: 'fake' });
      const [implement] = step(spec, dir);
      assert.equal(implement.node, 'implement');
      assert.match(implement.prompt, /Design approval on record: owner approved: drops sender X only/, `${name}: the implementer sees what was approved`);
    }
    // work that 1.50.0 already implemented, or already took to the merge, still waits for the design answer
    Object.assign(answers, { implement: { branch: 'b', checks: 'ok' }, integrate: { base: 'main', branch: 'feat', ok: true }, audit: { ok: true, gaps: [] }, issue: { url: 'u' }, pr: { number: 7, url: 'u' },
      review: { findings: [] }, post: { posted: true }, fix: { clean: true, decided: [] }, babysit: { state: 'MERGE READY', merge: true } });
    answers['plan-review'].hosted = true;
    // audit, review and verify only read, so they may run beside the open question
    const writes = tasks => tasks.map(t => t.node).filter(n => !['audit', 'review', 'verify'].includes(n));
    // inFlight: 1.50.0 handed the task out and stopped before its result, so it would come back as resumed
    const resume = (last, inFlight) => {
      const dir = temp('graph-'); const answer = answers[last]; if (inFlight) delete answers[last];
      for (let i = 0; i < 40; i++) if (step(old, dir).some(t => t.node === last)) break;
      answers[last] = answer;
      assert.deepEqual(writes(step(spec, dir)), ['design'], `${last}${inFlight ? ' in flight' : ''} on 1.50.0: only the design question is open`);
      done(spec, dir, { node: 'design', index: 0, attempt: 1, failed: 'the owner declined', final: true });
      for (let i = 0; i < 20; i++) assert.deepEqual(writes(step(spec, dir)), [], `${last}${inFlight ? ' in flight' : ''}: nothing changes after the owner declines`);
      assert.notEqual(status(spec, dir).state, 'running', `${last}: the declined run ends`);
    };
    answers.merge = { merged: true };
    // a new hosted run: declining also keeps the rejected plan out of a published issue
    const fresh = temp('graph-');
    for (let i = 0; i < 40; i++) if (step(spec, fresh).some(t => t.node === 'approve')) break;
    assert.deepEqual(next(spec, fresh).map(t => t.node), ['design'], 'a new hosted run: only the design question is open');
    done(spec, fresh, { node: 'design', index: 0, attempt: 1, failed: 'the owner declined', final: true });
    assert.deepEqual(next(spec, fresh), [], 'a new hosted run: nothing follows a declined design');
    assert.equal(status(spec, fresh).state, 'blocked');
    for (const last of ['implement', 'integrate', 'audit', 'pr', 'review', 'post', 'fix', 'babysit']) resume(last, false);
    for (const last of ['implement', 'integrate', 'pr', 'post', 'fix', 'babysit', 'merge']) resume(last, true);
  },
  // before and after on the 2026-12-18 incident: a reviewer that raises new edge cases every round
  C55() {
    const { check } = mod('spec.js'); const { status } = mod('run.js');
    const now = check(mod('yaml.js').parse(readFileSync(TASK_YAML, 'utf8')));
    // the graph before sizing (main at 8f7ceaf): no sizing, and plan-review counted every finding for five rounds
    const old = check(mod('yaml.js').parse(readFileSync(join(__dirname, 'fixtures', 'task-before-sizing.yaml'), 'utf8')));
    // round 1 raises 17 findings and every later round 14 new edge cases; none blocks the acceptance criteria
    const edges = round => Array.from({ length: round === 1 ? 17 : 14 }, (_, i) => `edge ${round}.${i}`);
    const walk = (spec, review) => {
      const dir = temp('graph-'); const seen = []; const prompts = {};
      drive(spec, dir, t => {
        seen.push(t.node); prompts[`${t.node}.r${t.round ?? 1}`] = t.prompt;
        switch (t.node) {
          case 'size': return { effort: 'small', grill: false, budget: 45, notes: 'Starlette cancels the stream on disconnect; the reply is saved only on completion' };
          case 'research': return { notes: 'n' };
          case 'grill': return { answers: 'a' };
          case 'reresearch': return { ready: true, effort: 'large', questions: [], notes: 'n' };
          case 'draft': return { plan_file: `/p${t.round}` };
          case 'plan-review': return { effort: 'small', ...review(t.round), plan_file: `/p${t.round}`, hosted: true, tasks: [{ id: 't1' }] };
          case 'effort-gate': return effortGate(t);
          case 'approve': return { merge: false };
          case 'design': return { approval: 'none needed' };
          case 'issue': return { url: 'u' };
          case 'implement': return { branch: 'b', checks: 'ok' };
          case 'integrate': return { base: 'main', branch: 'feat', ok: true };
          case 'audit': return { ok: true, gaps: [] };
          case 'pr': return { number: 7, url: 'u' };
          case 'review': return { findings: [] };
          case 'post': return { posted: true };
          case 'fix': return { clean: true, decided: [] };
          case 'babysit': return { state: 'MERGE READY', merge: false };
          case 'continue': return { done: true };
          case 'recap': return { text: 'r' };
          default: throw new Error(`unexpected node ${t.node}`);
        }
      }, { request: 'switching chats loses the assistant reply and its thinking statuses' });
      return { dir, seen, prompts, plan: events(dir, 'loop-exit').find(e => e.loop === 'plan-rounds') };
    };
    // before: every edge case is actionable, so plan-review is never clean and no code is written
    const before = walk(old, round => ({ clean: false, findings: edges(round), followups: [] }));
    assert.deepEqual([before.plan.reason, before.plan.round], ['max_rounds', 5]);
    assert.ok(before.seen.includes('grill') && !before.seen.includes('implement'), 'before: grill ran and implement never started');
    assert.equal(status(old, before.dir).state, 'blocked');
    // after: small effort skips the grill, edge cases are follow-ups, round 1 is clean
    const after = walk(now, round => ({ clean: true, findings: [], followups: edges(round) }));
    assert.deepEqual([after.plan.reason, after.plan.round], ['until', 1]);
    assert.ok(!after.seen.includes('grill') && after.seen.includes('implement') && after.seen.includes('pr'), 'after: no grill, code and a PR');
    assert.equal(status(now, after.dir).state, 'done');
    // after, a round 1 blocker is fixed and round 2 only verifies it
    const fixed = walk(now, round => round === 1 ? { clean: false, findings: ['blocker: reply lost when the stream is cancelled before the first token'], followups: edges(1) } : { clean: true, findings: [], followups: [] });
    assert.deepEqual([fixed.plan.reason, fixed.plan.round], ['until', 2]);
    assert.match(fixed.prompts['plan-review.r2'], /Earlier findings: \["blocker: reply lost[^\]]*\]\. When there are earlier findings, verify each fix and raise a\s+new finding only if it is a blocker/);
  },
};
