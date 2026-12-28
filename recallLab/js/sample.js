// A small course to try the app with. Research methods, because most degrees teach some.
import { uid } from './store.js';
import { parseNotes } from './notes.js';
import { isoDay } from './logic.js';

const TOPICS = [
  ['Hypothesis testing', `# Kinds of error
Type I error: rejecting the null hypothesis when it is actually true.
Type II error: failing to reject the null hypothesis when it is actually false.
Statistical power: the probability of rejecting the null hypothesis when it is false.

# Reading a p-value
A p-value is the probability of getting results at least as extreme as those observed, assuming the null hypothesis is true. It is not the probability that the null hypothesis is true.
The significance level is chosen before the data are collected and is often set at 0.05.`, ['at least as extreme', 'before', '0.05']],
  ['Sampling', `# Ways to choose a sample
Simple random sampling: every member of the population has an equal chance of being chosen.
Stratified sampling: the population is divided into subgroups and a random sample is drawn from each one.
Cluster sampling: the population is divided into groups and whole groups are chosen at random.
Convenience sampling: using whoever is easiest to reach.

# Error and bias
A larger random sample reduces sampling error, but it does not remove bias.`, ['sampling error', 'bias']],
  ['Reliability and validity', `# Key terms
Reliability: how consistent a measurement is when it is repeated.
Validity: whether a measurement captures what it is meant to capture.
Confounding variable: a third factor related to both the supposed cause and the outcome.

# How they relate
A measure can be reliable without being valid.
Randomly assigning people to groups helps to control for confounding variables.`, ['reliable', 'valid', 'Randomly assigning']],
];

export function sample(day) {
  const course = { id: uid(), name: 'Research Methods (sample)', exam: isoDay(day + 17), colour: 'yellow' };
  const topics = [], cards = [];
  for (const [name, notes, hide] of TOPICS) {
    const t = { id: uid(), course: course.id, name, notes, skip: [] };
    topics.push(t);
    const left = [...hide];
    for (const b of parseNotes(notes)) {
      if (b.pair) cards.push({ id: uid(), topic: t.id, type: 'qa', front: b.pair.front, back: b.pair.back, src: b.pair.src, ctx: b.ctx, srs: null });
      else for (const part of b.parts) for (let from = 0; left.length && part.indexOf(left[0], from) >= 0;) {
        const s = part.indexOf(left[0], from), e = s + left.shift().length;
        cards.push({ id: uid(), topic: t.id, type: 'blank', text: part, s, e, src: part, ctx: b.ctx, srs: null });
        from = e;
      }
    }
  }
  return { course, topics, cards };
}
