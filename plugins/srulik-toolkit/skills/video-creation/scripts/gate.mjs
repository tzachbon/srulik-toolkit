// Decides whether a video may be delivered. Pure: facts in, list of problems out.
// deliver.mjs is the only script that writes the finished file, and it stops on any problem here.
export const NARRATED = ['explainer', 'walkthrough', 'tutorial', 'report', 'recap'];
export const MAY_BE_SILENT = ['demo', 'launch', 'title', 'loop', 'music'];

// Set from films measured with review.mjs: good ones stay under both, slide decks go over.
export const FLOOR = { still: 0.25, empty: 0.75, longestStill: 4, wordsPerMinute: 60 };

// Digits in any script, English number words from ten up, and small ones where they make a claim ("three times").
// Plain "one" or "two" stay out: "two threads" describes the picture. A measure ("nine minutes") does not,
// but "one day" and "wait one second" are only speech.
const FEW = 'two|three|four|five|six|seven|eight|nine', SMALL = `one|${FEW}`;
const TIME = '(?:second|minute|hour|day|week|month|year)s?';
const UNIT = '(?:dollar|euro|pound|cent|meter|metre|mile|foot|inch|gram|litre|liter|degree|(?:kilo|centi|milli)(?:meter|metre|gram))s?|feet|inches';
const NUMBER = new RegExp([
  '\\p{N}[\\p{N},.]*\\p{N}|\\p{N}',
  '\\b(?:ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty|(?:hundred|thousand|million|billion|trillion)s?|half|twice|doubled?|doubles|tripled?|triples)\\b',
  `\\b(?:${FEW})(?= ${TIME}\\b)`,
  `\\b(?:${SMALL})(?= (?:${UNIT})\\b| times\\b| percent\\b| out of\\b| in (?:${SMALL}|ten|\\p{N}))`,
].join('|'), 'giu');
const plain = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();

// Numbers in `text` that no fact covers. A fact covers the exact words in its `says`, as whole words.
export function unsourced(text, facts) {
  const line = plain(text), covered = [], letter = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
  for (const { says, source } of facts) {
    const words = plain(says ?? '');
    if (!words || !source?.trim()) continue;
    for (let i = line.indexOf(words); i >= 0; i = line.indexOf(words, i + 1))
      if (!letter(line[i - 1]) && !letter(line[i + words.length])) covered.push([i, i + words.length]);
  }
  return [...line.matchAll(NUMBER)]
    .filter((m) => !covered.some(([a, b]) => m.index >= a && m.index + m[0].length <= b))
    .map((m) => m[0]);
}

export function gate({ film, media, heard, shown, metrics, review, source }) {
  const no = [];
  const lines = film.lines ?? [], facts = film.facts ?? [];
  const narrated = NARRATED.includes(film.kind);

  if (!narrated && !MAY_BE_SILENT.includes(film.kind))
    no.push(`film.json "kind" must be one of ${[...NARRATED, ...MAY_BE_SILENT].join(', ')}.`);
  if (narrated && !lines.length)
    no.push(`This is an informative film (${film.kind}), so it needs a voice-over. film.json has no "lines".`);
  if (!narrated && !lines.length) {
    if (!film.silentBecause?.trim()) no.push('A silent film needs "silentBecause": the user\'s own words asking for no voice.');
    if (facts.some((f) => !f.name)) no.push('This film states facts, so it informs. Give it a narrated kind and a voice-over.');
  }
  if (lines.length) {
    if (!media?.voice) no.push('There is no voice track. Run voice.mjs. If it finds no engine, stop and tell the user.');
    else if (JSON.stringify(media.spoken) !== JSON.stringify(lines.map((l) => l.say))) no.push('The voice track speaks an older script. Run voice.mjs again.');
    if (media?.picture && media.duration < media.voiceEnd) no.push(`The film ends at ${media.duration}s, before the narrator does at ${media.voiceEnd}s.`);
    const pace = lines.map((l) => l.say).join(' ').split(/\s+/).length / ((media?.duration ?? 0) / 60);
    if (narrated && pace < FLOOR.wordsPerMinute) no.push(`The narrator says ${Math.round(pace)} words a minute, so most of the film is silent. The least is ${FLOOR.wordsPerMinute}.`);
    if (!heard) no.push('The finished sound was not transcribed, so nobody knows the voice is in it.');
    else {
      if (heard.error > 0.12) no.push(`The transcript differs from the script by ${Math.round(heard.error * 100)}%.`);
      if (heard.missingNumbers?.length) no.push(`Numbers in the script were not heard: ${heard.missingNumbers.join(', ')}.`);
    }
  }
  if (media?.sound === 'missing') no.push('The film lists sounds, but there is no sound track. Run sound.mjs.');
  if (media?.sound === 'stale') no.push('The sound track was made for another version of the film. Run sound.mjs again.');

  for (const { id, say } of lines)
    for (const n of unsourced(say, facts)) no.push(`Line "${id}" says "${n}" without a source in "facts".`);
  for (const text of shown ?? [])
    for (const n of unsourced(text, facts)) no.push(`The picture shows "${n}" (in "${text}") without a source in "facts".`);

  if (!media?.picture) no.push('There is no final picture. Run render.mjs.');
  else if (media.draft) no.push('The picture is a draft render. Run render.mjs without --draft.');
  else if (media.source !== source) no.push('The film changed after the picture was rendered. Render again.');

  if (!metrics) no.push('The picture was not measured. Run review.mjs.');
  else {
    if (metrics.still > FLOOR.still) no.push(`Nothing moves in ${Math.round(metrics.still * 100)}% of the film. The limit is ${FLOOR.still * 100}%.`);
    if (metrics.longestStill > FLOOR.longestStill) no.push(`The picture stands still for ${metrics.longestStill}s at ${metrics.longestStillAt}s. The limit is ${FLOOR.longestStill}s.`);
    if (metrics.empty > FLOOR.empty) no.push(`On average ${Math.round(metrics.empty * 100)}% of the frame is flat background. The limit is ${FLOOR.empty * 100}%.`);
  }

  const rounds = (review?.rounds ?? []).filter((r) => r.verdict?.trim()), last = rounds.at(-1);
  if (!last) no.push('Nobody reviewed the film. Follow "Review" in SKILL.md and write review.json.');
  else {
    if (last.source !== source) no.push('The film changed after the last review. Review it again.');
    else if (last.draft !== false) no.push('The film was reviewed only as a draft. Review the final render.');
    if (new Set(rounds.map((r) => r.source)).size < 2) no.push('The first version was never revised. Fix the weakest shots and review again.');
    const open = (last.findings ?? []).filter((f) => f.must && !f.fixed);
    for (const f of open) no.push(`Open review finding at ${f.at}s: ${f.problem}`);
  }
  return no;
}
