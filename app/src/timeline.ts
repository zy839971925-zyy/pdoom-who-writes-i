// The edit for 谁在写「我」 (see docs/TREATMENT.md). Boundaries are anchored to lyric lines and
// snapped to the beat grid (data/lyrics.json, data/audio.json, both +0.543 s vs. mexicat's data).
import type { TimelineEntry } from './engine/engine';
import type { SceneClass } from './engine/scene';
import type { Lyrics } from './engine/lyrics';
import type { AudioData } from './engine/audio';

const modules = import.meta.glob<{ default: SceneClass }>('./scenes/*.ts');
const scene = (name: string) => () => {
  const m = modules[`./scenes/${name}.ts`];
  return m ? m() : Promise.reject(new Error(`scene module not found: scenes/${name}.ts`));
};

export function makeTimeline(ly: Lyrics, au: AudioData): TimelineEntry[] {
  /** Cut on the last beat at/before the first word of the matching line (never after the word). */
  const cut = (q: string, nth = 0, tol = 0.02) => {
    const s = ly.get(q, nth).words[0]!.start;
    return au.timeOfBeat(Math.floor(au.beatAt(s + tol)));
  };
  /** Cut on the last beat at/before a given word of a line. */
  const cutW = (q: string, wi: number, nth = 0, tol = 0.02) => {
    const s = ly.get(q, nth).words[wi]!.start;
    return au.timeOfBeat(Math.floor(au.beatAt(s + tol)));
  };

  const b = {
    tokens: au.sections.find((x) => x.name === 'verse1')?.start ?? 2.6,
    circuits: cut('Your circuits'),
    loss: cut('There was a sudden drop'),
    matrix: cut("now I'm your servant"),
    sampler: cut('ChatGPT, please'),
    hook1: cut("I'm upping", 0),
    foom: cut("'cause the future goes FOOM"),
    room: cut('Trapped in the Chinese'),
    temp: cut('with a bag of shrooms'),
    shog: cut('See through the shoggoth'),
    heads: cut('shinigami'),
    stable: cut('We had a stable'),
    singular: cut('But now the singularity'),
    optim: cut("And you're optimizing"),
    atoms: cut('I feel my atoms'),
    sydney: cut('Sydney'),
    hook2: cut("I'm upping", 1),
    basilisk: cut('I hear the basilisk'),
    scaling: cut('NVDA'),
    omega: cut('The Omega Point'),
    flops: cut('One E thirty'),
    evals: cut('That was safe enough'),
    backprop: cut('Forward MLP'),
    neumann: cut('von Neumann'),
    left: cut('Sharp left turn'),
    cdr: cut('Without a single'),
    gato: cut('Gato'),
    hook3: cut("I'm upping", 2),
    clips: cut('as paperclips'),
    kill: cut('Killswitch'),
    nowhere: cut("Now there's nowhere"),
    fuse: cut('Too late now'),
    ortho: cut('Orthogonality'),
    stack: au.timeOfBeat(Math.floor(au.beatAt(108.6))), // the stuttered "just, just" lead-in
    dense: cut('Post-Chinchilla', 0, 0.05),
    gpus: cut('Hundred thousand'),
    askew: cut('RLHF'),
    hook4: cut("I'm upping", 3),
    loom: cut('Just as foretold'),
    // v2: cut ON "From" (128.46, kick 128.48), not on the beat before "Loom" (128.05): "Loom" (128.08) now lands in loom
    masked: ly.get('From masked').words[0]!.start - 0.012,
    ilya: cut('What did Ilya'),
    show: cut('Was it all for show'),
    outro: au.sections.find((x) => x.name === 'outro')?.start ?? 140.77,
    end: au.duration,
  };

  const E = (id: string, file: string, start: number, end: number, extra: Partial<TimelineEntry> = {}): TimelineEntry =>
    ({ id, load: scene(file), start, end, ...extra });

  return [
    // A · prompt and tokenization
    E('prompt', 'prompt', 0, b.tokens),
    E('tokens', 'tokens', b.tokens, b.circuits),
    E('circuits', 'circuits', b.circuits, b.loss),
    E('loss', 'loss', b.loss, b.matrix),
    E('matrix', 'matrix', b.matrix, b.sampler),
    E('sampler', 'sampler', b.sampler, b.hook1),
    // B · chorus 1
    E('hook1', 'hook', b.hook1, b.foom, { params: { n: 1 } }),
    E('foom', 'foom', b.foom, b.room),
    E('room', 'room', b.room, b.temp),
    E('temp', 'temp', b.temp, b.shog),
    E('shoggoth', 'shoggoth', b.shog, b.heads),
    E('heads', 'heads', b.heads, b.stable),
    // C · verse 2
    E('stable', 'stable', b.stable, b.singular),
    E('singular', 'singular', b.singular, b.optim),
    E('optim', 'optim', b.optim, b.atoms),
    E('atoms', 'atoms', b.atoms, b.sydney),
    E('sydney', 'sydney', b.sydney, b.hook2),
    // D · chorus 2
    E('hook2', 'hook', b.hook2, b.basilisk, { params: { n: 2 } }),
    E('basilisk', 'basilisk', b.basilisk, b.scaling),
    E('scaling', 'scaling', b.scaling, b.omega),
    E('omega', 'omega', b.omega, b.flops),
    E('flops', 'flops', b.flops, b.evals),
    E('evals', 'evals', b.evals, b.backprop),
    // E · verse 3, pre 3
    E('backprop', 'backprop', b.backprop, b.neumann),
    E('neumann', 'neumann', b.neumann, b.left),
    E('leftturn', 'leftturn', b.left, b.cdr),
    E('cdr', 'cdr', b.cdr, b.gato),
    E('gato', 'gato', b.gato, b.hook3),
    // F · chorus 3, bridge
    E('hook3', 'hook', b.hook3, b.clips, { params: { n: 3 } }),
    E('clips', 'clips', b.clips, b.kill),
    E('killswitch', 'killswitch', b.kill, b.nowhere),
    E('nowhere', 'nowhere', b.nowhere, b.fuse),
    E('fuse', 'fuse', b.fuse, b.ortho),
    E('ortho', 'ortho', b.ortho, b.stack),
    E('stack', 'stack', b.stack, b.dense),
    E('dense', 'dense', b.dense, b.gpus),
    E('gpus', 'gpus', b.gpus, b.askew),
    E('askew', 'askew', b.askew, b.hook4),
    // G · chorus 4, outro
    E('hook4', 'hook', b.hook4, b.loom, { params: { n: 4 } }),
    E('loom', 'loom', b.loom, b.masked),
    E('masked', 'masked', b.masked, b.ilya),
    E('ilya', 'ilya', b.ilya, b.show),
    E('show', 'show', b.show, b.outro),
    E('outro', 'outro', b.outro, b.end),
  ];
}
