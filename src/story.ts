import { crown } from './arenas.ts'
import type { Arena } from './arenas.ts'
import { counterpart, star } from './sim/moves.ts'
import type { Identity, Playable } from './sim/moves.ts'
import type { Look } from './render/face.ts'

// What is said before and after an Arcade fight. Six people spend a summer
// travelling together from the coast to one rooftop, and a star follows them.
// Every pairing has its own conversation, and it reads the same from either
// side, since either of the two may be the player.
export const gestures = [
  'rest',
  'ready',
  'open',
  'point',
  'folded',
  'hips',
  'chin',
  'heart',
  'belly',
  'bow',
  'away',
  'up',
  'tired',
  'count',
  'touch',
  'arrive',
] as const
export type Gesture = (typeof gestures)[number]
export const shots = ['wide', 'near', 'over', 'two', 'low', 'sky'] as const
export type Shot = (typeof shots)[number]
export type Beat = {
  /** Who speaks. Nobody is the story itself. */
  who: Identity | null
  text: string
  face?: Look
  pose?: Gesture
  shot?: Shot
  /** How bright the star over them is, from here on. */
  omen?: number
  /** What the one who listens does about it. */
  reply?: { face?: Look; pose?: Gesture }
}
type Rest = Omit<Beat, 'who' | 'text'>
const voice =
  (who: Identity | null) =>
  (text: string, face?: Look, pose?: Gesture, rest: Rest = {}): Beat => ({
    who,
    text,
    ...(face && { face }),
    ...(pose && { pose }),
    ...rest,
  })
const K = voice('kaia'),
  E = voice('elara'),
  R = voice('rumi'),
  Z = voice('zuri'),
  V = voice('veyra'),
  T = voice('tara'),
  S = voice(star),
  N = (text: string, rest: Rest = {}) => voice(null)(text, undefined, undefined, rest)

// One line for each place, and in each the same star is a little nearer.
export const places: Record<Arena, string> = {
  tide: 'Solstice Bay. The sun is up, and one star hasn’t noticed.',
  summit: 'Cloudbreak. The same star, a little closer. Nobody mentions it.',
  neon: 'The Koi Express, last train. The star keeps pace with the window.',
  shrine: 'Moon Gate. There’s a star in the water, and none in the sky above it.',
  panorama: 'Midnight District. The roof where it started. The sky is clear, and empty.',
  evenfall: 'She comes down the way evening does, all at once and without a sound.',
}

// How bright she is over each of them.
export const nearness: Record<Arena, number> = {
  tide: 0.5,
  summit: 0.7,
  neon: 0.9,
  shrine: 1,
  panorama: 0,
  evenfall: 0,
}

type Pair = `${Playable}-${Playable}`
export const meetings: Partial<Record<Pair, Beat[]>> = {
  'kaia-elara': [
    E('You still have the receipt.', ['half', 'own'], 'rest'),
    K('Two bowls, extra chili. I paid for that one. I want my money back.', ['fierce', 'smile'], 'hips'),
    E('It’s been three years.', ['half', 'own']),
    K('I know how long it’s been. You could have written.', ['sorrow', 'own'], 'away', { shot: 'near' }),
    E('I did. “Same roof. Midnight. I’m hungry.”', ['half', 'smile'], 'open', { shot: 'near' }),
    K('That’s not a letter. That’s an order.', ['joy', 'grin'], 'rest', { shot: 'two' }),
    E('Then hurry up. They close at two.', ['half', 'smile'], 'ready', { reply: { pose: 'ready' } }),
  ],
  'kaia-rumi': [
    K('Rumi. You’ve been drumming on that railing since breakfast.', ['own', 'own'], 'hips'),
    R('It’s a good railing. You swing on the two, by the way. Every time.', ['joy', 'grin'], 'count'),
    K('I don’t swing on anything. I just hit things.', ['fierce', 'smile'], 'rest'),
    R('Then come and hit this. I’ll count us in.', ['own', 'grin'], 'ready', { reply: { pose: 'ready' } }),
  ],
  'kaia-zuri': [
    Z('You fight like someone’s holding your dinner hostage.', ['joy', 'smile'], 'hips'),
    K('Someone usually is.', ['half', 'own'], 'belly'),
    Z('Then it’s a race. Catch me once, and I’m buying.', ['own', 'grin'], 'open'),
    K('You should not have said that to me.', ['wide', 'grin'], 'ready', {
      shot: 'near',
      reply: { pose: 'ready' },
    }),
  ],
  'kaia-veyra': [
    V('Right hook, left hook, right hook. I have you on a single page.', ['half', 'smile'], 'chin'),
    K('You wrote me down? Is there a drawing?', ['wide', 'smile'], 'open'),
    V('There is. You’re shouting in it.', ['half', 'own']),
    K('Good. Then you know what comes next.', ['fierce', 'grin'], 'ready', {
      shot: 'low',
      reply: { pose: 'ready' },
    }),
  ],
  'kaia-tara': [
    T('You stand like someone who’s about to leave.', ['own', 'own'], 'rest'),
    K('I stand like someone who’s about to hit you.', ['fierce', 'own'], 'hips'),
    T('It’s the same stance. Your heels are up.', ['half', 'own'], 'point', {
      reply: { face: ['wide', 'own'] },
    }),
    K('Fix me later. Hit me now.', ['fierce', 'grin'], 'ready', { shot: 'near', reply: { pose: 'ready' } }),
  ],
  'elara-rumi': [
    R('Elara never warms up. I find that rude.', ['own', 'smile'], 'hips'),
    E('I was warm on the train.', ['half', 'own'], 'rest'),
    R('You were asleep on the train.', ['wide', 'own'], 'open'),
    E('Yes. It was very warm.', ['shut', 'smile'], 'ready', {
      shot: 'near',
      reply: { face: ['joy', 'grin'], pose: 'ready' },
    }),
  ],
  'elara-zuri': [
    Z('Does your face do anything else?', ['own', 'smile'], 'chin'),
    E('It’s smiling.', ['own', 'own'], 'rest', { shot: 'near' }),
    Z('That’s smiling? Show me angry.', ['wide', 'grin'], 'open'),
    E('Come closer.', ['own', 'own'], 'ready', { shot: 'near', reply: { pose: 'ready' } }),
  ],
  'elara-veyra': [
    V(
      'Silver medal. You dropped your guard before the last kick. I wrote “fatigue.”',
      ['half', 'own'],
      'chin',
    ),
    E('I was hungry.', ['half', 'own'], 'rest'),
    V('I can correct it.', ['own', 'smile'], 'open'),
    E('Correct it. Then write down what happens now.', ['fierce', 'own'], 'ready', {
      shot: 'low',
      reply: { pose: 'ready' },
    }),
  ],
  'elara-tara': [
    E('You haven’t moved in an hour.', ['half', 'own'], 'folded'),
    T('Neither have you.', ['own', 'own'], 'rest'),
    E('I was waiting for you to start.', ['half', 'own']),
    T('So was I. Good. Now we’ve both started.', ['own', 'smile'], 'ready', {
      shot: 'two',
      reply: { pose: 'ready' },
    }),
  ],
  'rumi-zuri': [
    R('I put his chair by the ring. I didn’t know where else it should go.', ['sorrow', 'own'], 'away'),
    Z(
      'I saw it. I still hear him, you know. At the harbor. On the train. Four beats.',
      ['sorrow', 'smile'],
      'heart',
    ),
    R('I don’t. I play every part he played, and it won’t come.', ['sorrow', 'frown'], 'rest', {
      shot: 'near',
    }),
    Z('That’s because you’re playing alone.', ['own', 'own'], 'open', { shot: 'near' }),
    R('One last set, then. You and me. As loud as it goes.', ['own', 'smile'], 'touch', {
      shot: 'two',
      reply: { pose: 'touch' },
    }),
    Z('You count it in.', ['joy', 'smile'], 'ready'),
    R('One. Two.', ['fierce', 'grin'], 'count', { shot: 'near' }),
  ],
  'rumi-veyra': [
    R(
      'You copied my whole combination this morning. I watched you do it with a spoon.',
      ['own', 'smile'],
      'hips',
    ),
    V('It has a rhythm I can’t place. Where did you learn it?', ['own', 'own'], 'chin'),
    R('Behind a drum kit. You can’t write that down.', ['own', 'own'], 'heart', { shot: 'near' }),
    V('Everyone tells me that. Once.', ['half', 'smile'], 'ready', {
      shot: 'low',
      reply: { face: ['joy', 'grin'], pose: 'ready' },
    }),
  ],
  'rumi-tara': [
    T('You hum when you hit.', ['own', 'own'], 'rest'),
    R('It keeps my feet honest. Does it bother you?', ['own', 'own'], 'open'),
    T('No. The mountain was very quiet.', ['half', 'smile'], 'rest', { shot: 'near' }),
    R('Then I’ll be loud.', ['joy', 'grin'], 'ready', { reply: { pose: 'ready' } }),
  ],
  'zuri-veyra': [
    V('Stand still. I only need a moment.', ['half', 'own'], 'point'),
    Z('Is this for the book, or for a picture?', ['joy', 'smile'], 'hips'),
    V('The book. Your footwork never repeats. It’s very untidy.', ['half', 'frown'], 'chin'),
    Z('It’s called dancing. Put that.', ['own', 'grin'], 'ready', {
      shot: 'near',
      reply: { pose: 'ready' },
    }),
  ],
  'zuri-tara': [
    Z('Dance with me.', ['joy', 'grin'], 'open'),
    T('I don’t dance.', ['own', 'own'], 'folded'),
    Z('You step. You turn. You plant your feet. What do you call that?', ['own', 'smile'], 'hips'),
    T('Tuesday.', ['half', 'own'], 'ready', {
      shot: 'near',
      reply: { face: ['joy', 'grin'], pose: 'ready' },
    }),
  ],
  'veyra-tara': [
    T('I said to bring a sparring partner. You brought five people.', ['own', 'own'], 'folded'),
    V('I overprepared.', ['half', 'smile'], 'open'),
    T('And the pen?', ['half', 'own'], 'open'),
    V('On the train. I’ll have to remember this one with my hands.', ['own', 'own'], 'rest', {
      shot: 'near',
    }),
    T('No one has ever learned it any other way.', ['own', 'smile'], 'heart', { shot: 'near' }),
    V('Then that’s why the page is blank.', ['wide', 'own'], 'chin'),
    T('Now you’re paying attention. Again, from the gate.', ['own', 'own'], 'bow', {
      shot: 'two',
      reply: { pose: 'bow' },
    }),
  ],
}

type Won = Record<Playable, Partial<Record<Playable, Beat[]>>>
// Whoever lost speaks first. She has earned it.
export const partings: Won = {
  kaia: {
    elara: [
      E('You learned to wait.', ['half', 'breath'], 'tired'),
      K('You were gone three years. I got practice.', ['own', 'smile'], 'rest', { shot: 'near' }),
      E('I’m buying.', ['shut', 'smile'], 'rest', { shot: 'near', reply: { face: ['joy', 'grin'] } }),
    ],
    rumi: [
      R('You came in late. You did that on purpose.', ['wide', 'breath'], 'tired'),
      K('I came in hungry. Same thing.', ['joy', 'grin'], 'belly'),
    ],
    zuri: [
      Z('You cut the ring in half. Who cuts a ring in half?', ['wide', 'breath'], 'tired'),
      K('You said you were buying. I want dumplings.', ['joy', 'grin'], 'belly'),
    ],
    veyra: [
      V('That last one wasn’t on the page.', ['half', 'breath'], 'chin'),
      K('I made it up on the way over.', ['joy', 'grin'], 'hips'),
    ],
    tara: [
      T('Heels down, at the end. Better.', ['half', 'smile'], 'tired'),
      K('You were teaching me? During that?', ['wide', 'gasp'], 'open'),
    ],
  },
  elara: {
    kaia: [
      K(
        'Fine. Two bowls. I’ll keep this receipt as well. Start a collection.',
        ['half', 'breath'],
        'tired',
      ),
      E('Keep it. I’m not leaving before the next one.', ['own', 'smile'], 'open', { shot: 'near' }),
      K('Say that again.', ['wide', 'own'], 'rest', { shot: 'near' }),
      E('I’m hungry.', ['shut', 'smile'], 'away', { reply: { face: ['joy', 'grin'] } }),
    ],
    rumi: [
      R('I never got inside. It was like boxing a gate.', ['wince', 'breath'], 'tired'),
      E('You got inside twice. I’ll feel both of them tomorrow.', ['half', 'own'], 'belly'),
    ],
    zuri: [
      Z('There! You smiled. I saw it.', ['wide', 'grin'], 'point'),
      E('I told you. I have been all day.', ['own', 'own'], 'rest', { shot: 'near' }),
    ],
    veyra: [
      V('I knew that kick was coming. I have four pages on it.', ['half', 'breath'], 'tired'),
      E('Then you need a fifth.', ['half', 'smile'], 'folded'),
    ],
    tara: [
      T('A long leg, and no hurry. No one needs more than that.', ['shut', 'smile'], 'tired'),
      E('And lunch.', ['own', 'own'], 'belly', { shot: 'near' }),
    ],
  },
  rumi: {
    kaia: [
      K('I heard you counting, and I still walked into it.', ['wince', 'grimace'], 'tired'),
      R('Everybody does. That’s why they call it a hook.', ['joy', 'grin'], 'hips'),
    ],
    elara: [
      E('You don’t stop.', ['half', 'breath'], 'tired'),
      R('You don’t stop in the middle of a song.', ['own', 'smile'], 'heart'),
    ],
    zuri: [
      Z('There it is. You heard it that time.', ['joy', 'breath'], 'tired'),
      R('Halfway through. I thought it was you.', ['wide', 'own'], 'heart', { shot: 'near' }),
      Z('It was all three of us.', ['sorrow', 'smile'], 'touch', {
        shot: 'two',
        reply: { face: ['joy', 'smile'], pose: 'touch' },
      }),
    ],
    veyra: [
      V('I had every step, and I still came in late.', ['own', 'breath'], 'chin'),
      R('That’s the part you can’t copy. You were counting. I was listening.', ['own', 'smile'], 'heart'),
    ],
    tara: [
      T('I lost the count.', ['half', 'breath'], 'tired'),
      R('You had a count! I saw your foot going.', ['wide', 'grin'], 'point', {
        reply: { face: ['shut', 'smile'] },
      }),
    ],
  },
  zuri: {
    kaia: [
      K('Hold still for one second.', ['wince', 'breath'], 'tired'),
      Z('I did. You were hitting where I used to be.', ['joy', 'grin'], 'hips'),
    ],
    elara: [
      E('You were upside down.', ['half', 'breath'], 'tired'),
      Z('And you’re the one who stopped to look.', ['own', 'grin'], 'hips', {
        reply: { face: ['shut', 'smile'] },
      }),
    ],
    rumi: [
      R('You kept time the whole way. I was following you.', ['own', 'breath'], 'tired'),
      Z('I was following him. Listen. He’s still going.', ['shut', 'smile'], 'heart', { shot: 'near' }),
      R('Four beats.', ['sorrow', 'smile'], 'heart', { shot: 'two' }),
    ],
    veyra: [
      V('Eleven pages, and the last one only says “sideways.”', ['half', 'breath'], 'tired'),
      Z('That’s the best one. Frame that one.', ['joy', 'grin'], 'open'),
    ],
    tara: [
      T('I was facing the wrong way.', ['own', 'breath'], 'tired'),
      Z('You were facing the sun. So was I. That’s the whole trick.', ['joy', 'smile'], 'open'),
    ],
  },
  veyra: {
    kaia: [
      K('You hit me with my own hook!', ['wide', 'shout'], 'point'),
      V('It’s a good hook. I’d look after it.', ['half', 'smile'], 'folded'),
    ],
    elara: [
      E('You fixed my kick.', ['half', 'breath'], 'tired'),
      V('You were starting it a little late. You can have the note.', ['own', 'smile'], 'open'),
    ],
    rumi: [
      R('You played it back to me.', ['sorrow', 'breath'], 'tired'),
      V('Note for note. Whoever wrote it was very good.', ['own', 'smile'], 'rest'),
      R('He was.', ['sorrow', 'smile'], 'heart', { shot: 'near' }),
    ],
    zuri: [
      Z('You danced! Right at the end, that was dancing.', ['joy', 'breath'], 'tired'),
      V('It was a copy.', ['half', 'own'], 'chin'),
      Z('That’s how everyone starts.', ['joy', 'grin'], 'hips', {
        shot: 'near',
        reply: { face: ['half', 'smile'] },
      }),
    ],
    tara: [
      T('There. Now you have it.', ['shut', 'smile'], 'tired'),
      V('I do. And I can’t write it down.', ['wide', 'own'], 'chin', { shot: 'near' }),
      T('No. Annoying, isn’t it?', ['half', 'smile'], 'rest', {
        shot: 'near',
        reply: { face: ['joy', 'smile'] },
      }),
    ],
  },
  tara: {
    kaia: [
      K('It’s like punching a temple.', ['wince', 'breath'], 'tired'),
      T('The temple is older. It complains less.', ['half', 'own'], 'rest', {
        reply: { face: ['joy', 'grin'] },
      }),
    ],
    elara: [
      E('I kicked you, and you just looked at me.', ['half', 'breath'], 'tired'),
      T('It was a good kick. I was admiring it.', ['own', 'smile'], 'bow'),
    ],
    rumi: [
      R('You stopped the whole song with one hand.', ['wide', 'breath'], 'tired'),
      T('Only the chorus. You may start it again.', ['half', 'smile'], 'open'),
    ],
    zuri: [
      Z('You planted one foot, and I bounced off a whole mountain.', ['wince', 'breath'], 'tired'),
      T('It was a good song. It had an end.', ['shut', 'smile'], 'rest'),
    ],
    veyra: [
      V('I still don’t have the last step.', ['sorrow', 'breath'], 'tired'),
      T('No. You’ll have to come back tomorrow.', ['half', 'own'], 'rest', { shot: 'near' }),
      V('You’ve been saying that on purpose.', ['wide', 'smile'], 'point'),
      T('It’s the last technique.', ['half', 'smile'], 'bow', { shot: 'two' }),
    ],
  },
}

// The sixth fight. She has watched every one of them from the same place.
export const visits: Record<Playable, { before: Beat[]; after: Beat[] }> = {
  kaia: {
    before: [
      S('One thousand, eight hundred and twelve.', ['shut', 'own'], 'rest', { shot: 'near' }),
      K('One thousand, eight hundred and twelve what?', ['wide', 'own'], 'hips'),
      S('Rounds. On this roof. You always looked up when you lost.', ['half', 'smile'], 'open'),
      K('So you’ve seen everything I’ve got. And you still came down.', ['fierce', 'smile'], 'rest', {
        shot: 'near',
      }),
      S('I have never been in one.', ['own', 'own'], 'ready', {
        shot: 'low',
        reply: { face: ['fierce', 'grin'], pose: 'ready' },
      }),
    ],
    after: [
      S('One thousand, eight hundred and thirteen.', ['half', 'breath'], 'rest'),
      K('You’re counting the one you lost?', ['joy', 'breath'], 'hips'),
      S('It’s the first one I was in.', ['own', 'smile'], 'heart', { shot: 'near' }),
      K('Then come down and eat. Loser buys.', ['joy', 'grin'], 'open', {
        shot: 'two',
        reply: { face: ['joy', 'smile'] },
      }),
    ],
  },
  elara: {
    before: [
      S('You came home.', ['half', 'smile'], 'rest', { shot: 'near' }),
      E('Have we met?', ['half', 'own'], 'folded'),
      S(
        'Three years. Forty-one cities. You used to say good night to me from the window.',
        ['own', 'own'],
        'open',
      ),
      E('You never said it back.', ['sorrow', 'own'], 'rest', { shot: 'near' }),
      S('I’m saying it now.', ['own', 'own'], 'ready', {
        shot: 'low',
        reply: { face: ['fierce', 'own'], pose: 'ready' },
      }),
    ],
    after: [
      S('Will you go away again?', ['half', 'breath'], 'rest'),
      E('Probably. You could come with me.', ['half', 'breath'], 'open'),
      S('I always did.', ['shut', 'smile'], 'heart', { shot: 'near' }),
      E('Good night, then.', ['shut', 'smile'], 'up', { shot: 'near' }),
    ],
  },
  rumi: {
    before: [
      S('One. Two. Three. Four.', ['shut', 'own'], 'count', { shot: 'near' }),
      R('Where did you hear that?', ['wide', 'own'], 'rest', { shot: 'near' }),
      S(
        'He closed the club every night, and then he played it for an empty street. I was listening.',
        ['sorrow', 'own'],
        'open',
      ),
      R('No one else has that. No one kept it.', ['sorrow', 'gasp'], 'heart', { shot: 'near' }),
      S('I keep everything. I don’t know how to give it back.', ['sorrow', 'own'], 'open'),
      R('I do. Hands up.', ['fierce', 'smile'], 'ready', { shot: 'low', reply: { pose: 'ready' } }),
    ],
    after: [
      S('One. Two. Three.', ['half', 'breath'], 'count'),
      R('Four.', ['sorrow', 'smile'], 'heart', { shot: 'near' }),
      S('He always left the last one for you.', ['half', 'smile'], 'open', { shot: 'near' }),
      R('I know. Thank you for keeping it.', ['joy', 'smile'], 'touch', {
        shot: 'two',
        reply: { pose: 'touch' },
      }),
    ],
  },
  zuri: {
    before: [
      Z('The sun was right there. I’ve chased it the whole way from the harbor.', ['wide', 'own'], 'point'),
      S('Everyone does. I’m what’s left when it goes.', ['half', 'own'], 'rest', { shot: 'near' }),
      Z('Do you dance?', ['own', 'smile'], 'hips'),
      S('No one has ever asked me.', ['sorrow', 'own'], 'away', { shot: 'near' }),
      Z('I’m asking.', ['joy', 'grin'], 'ready', {
        shot: 'near',
        reply: { face: ['wide', 'smile'], pose: 'ready' },
      }),
    ],
    after: [
      Z('You led! At the end there, you were leading.', ['wide', 'breath'], 'point'),
      S('Was that dancing?', ['wide', 'own'], 'rest', { shot: 'near' }),
      Z('That was dancing. Same time tomorrow?', ['joy', 'grin'], 'open'),
      S('I’ve never missed one.', ['joy', 'smile'], 'heart', { shot: 'near' }),
    ],
  },
  veyra: {
    before: [
      V('I have a thousand forms, and one blank page.', ['own', 'own'], 'chin'),
      S('It isn’t blank. You only ever opened it indoors.', ['half', 'smile'], 'open', { shot: 'near' }),
      V('It was you. The thousand and first.', ['wide', 'gasp'], 'rest', { shot: 'near' }),
      S('I’m all of them. Yours as well. Shall I show you?', ['own', 'own'], 'open', { shot: 'low' }),
      V('Slowly, please. I left my pen on the train.', ['fierce', 'smile'], 'ready', {
        reply: { pose: 'ready' },
      }),
    ],
    after: [
      V('I could fill the page now.', ['half', 'breath'], 'chin'),
      S('Will you?', ['half', 'breath'], 'rest', { shot: 'near' }),
      V('No. I’d stop coming outside.', ['shut', 'smile'], 'up', {
        shot: 'near',
        reply: { face: ['joy', 'smile'] },
      }),
    ],
  },
  tara: {
    before: [
      T('You used to rest on top of the gate.', ['half', 'own'], 'rest'),
      S('You used to leave it open for me.', ['half', 'smile'], 'rest', { shot: 'near' }),
      T('Eleven years, and I never asked what you wanted.', ['sorrow', 'own'], 'open'),
      S('A turn.', ['own', 'own'], 'open', { shot: 'near' }),
      T('Then come in.', ['shut', 'smile'], 'bow', { shot: 'two', reply: { pose: 'bow' } }),
    ],
    after: [
      S('Thank you for the turn.', ['half', 'breath'], 'bow'),
      T('Your heels were up.', ['half', 'breath'], 'point'),
      S('I don’t usually have a floor.', ['wide', 'own'], 'rest', {
        shot: 'near',
        reply: { face: ['joy', 'smile'] },
      }),
      T('Tomorrow, then. We’ll start with standing.', ['half', 'smile'], 'open', { shot: 'near' }),
    ],
  },
}
// How the rooftop leaves off, once an old score is settled.
const omen = N('Up above the roof, a single star has come out.', { shot: 'sky', omen: 1.25 })

// What plays before an Arcade fight, and after one that the player wins.
export function before(hero: Playable, rival: Identity, arena: Arena): Beat[] {
  if (rival === star)
    return [
      N(places[crown], { reply: { pose: 'arrive', face: ['shut', 'own'] }, shot: 'wide' }),
      ...visits[hero].before,
    ]
  const talk = meetings[`${hero}-${rival}`] ?? meetings[`${rival}-${hero}`] ?? []
  return [N(places[arena], { shot: 'sky', omen: nearness[arena] }), ...talk]
}
export function after(hero: Playable, rival: Identity): Beat[] {
  if (rival === star) return visits[hero].after
  const talk = partings[hero][rival] ?? []
  return rival === counterpart(hero) ? [...talk, omen] : talk
}
