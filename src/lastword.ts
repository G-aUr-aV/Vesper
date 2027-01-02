import type { Fight } from './sim/fight.ts'
import type { Identity } from './sim/moves.ts'

// What the winner says to the one she beat, outside the story. Two for every
// pairing, mirrors too, so a rematch doesn't end on the same note.
export const lastWords: Record<Identity, Partial<Record<Identity, readonly string[]>>> = {
  kaia: {
    kaia: ['Nice hook. Where’d you get it?', 'I always wondered who’d win that.'],
    elara: ['Three years of waiting, and you still kick first.', 'That’s one bowl. Best of two?'],
    rumi: ['You count to four. I hit on three.', 'Play something faster next time.'],
    zuri: ['Got you! Dumplings. Now.', 'You can’t dance there. I’m standing on it.'],
    veyra: ['Turn the page. I’m not on that one.', 'Draw me smiling this time.'],
    tara: ['Heels down. See? I do listen.', 'Even a gate opens if you knock hard enough.'],
    vesper: ['Come down and eat. You’re buying.', 'You had the best seat for that one.'],
  },
  elara: {
    elara: ['We were both late. I was less late.', 'I’d have done the same. I did.'],
    kaia: ['You swing before you look. You always did.', 'Two bowls. Extra chili. You’re paying.'],
    rumi: ['It was a good song. It was in my way.', 'I heard you coming. So did the street.'],
    zuri: ['This is my happy face.', 'You moved a lot. I moved once.'],
    veyra: ['Write down “gold.”', 'Page five: don’t stand there.'],
    tara: ['You started first. Thank you.', 'That was a long hour. I’m hungry.'],
    vesper: ['Good night.', 'You’re closer than you look.'],
  },
  rumi: {
    rumi: ['Two drummers. One of us had to rush.', 'That was a solo. Sorry.'],
    kaia: ['You swing on two. I did tell you.', 'Big sound. Work on the rests.'],
    elara: ['Still warm from the train?', 'You missed your cue, sleepyhead.'],
    zuri: ['Four beats. You were right, he’s still going.', 'You lead the next one.'],
    veyra: ['You had the notes. I had the groove.', 'Put the spoon down and listen.'],
    tara: ['Too loud?', 'Your foot was tapping. I saw it.'],
    vesper: ['Four. That one’s mine.', 'You kept the time. I kept the beat.'],
  },
  zuri: {
    zuri: ['One of us had to take the bow.', 'I make that look so good.'],
    kaia: ['Missed me. Dinner’s on you, then.', 'So hungry, and so slow. Poor thing.'],
    elara: ['There! Angry! I knew it was in there.', 'Blink once if you had fun.'],
    rumi: ['You were counting. I was dancing.', 'Again! From the top, and louder.'],
    veyra: ['Did you get all that? I can do it again.', 'Write this down: whoosh.'],
    tara: ['Happy Tuesday!', 'Even mountains sway a little.'],
    vesper: ['The sun always comes back up.', 'You’re getting good at this. Tomorrow?'],
  },
  veyra: {
    veyra: ['I’ve read this one. I knew how it ended.', 'One of us copied the other. I forget who.'],
    kaia: ['Right hook, left hook, right hook. As written.', 'Shout again. I’m finishing the drawing.'],
    elara: ['“Fatigue.” I stand by it.', 'Corrected. You can read it over lunch.'],
    rumi: ['I learned that with a spoon. Imagine me with a drum.', 'It’s in four. I have it now.'],
    zuri: ['Footwork: untidy. Result: also untidy.', 'Stand still. There. Thank you.'],
    tara: [
      'Was that the last step? It felt like the last step.',
      'I’d write that down, but you’d only smile.',
    ],
    vesper: ['One thousand and one.', 'Hold that light still. I nearly have it.'],
  },
  tara: {
    tara: ['We should both go home.', 'The mountain has two sides.'],
    kaia: ['Your heels are still up.', 'Eat first. Then hit me.'],
    elara: ['An hour well spent.', 'You waited. I waited longer.'],
    rumi: ['Now listen. That’s quiet.', 'Your last beat came early.'],
    zuri: ['Wednesday.', 'That was a step, too.'],
    veyra: ['Again. From the gate.', 'You were thinking. I heard it.'],
    vesper: ['The gate is open. Use it next time.', 'Standing is most of it.'],
  },
  vesper: {
    kaia: ['You looked up again.', 'I’ve watched that hook since you were small.'],
    elara: ['Good night, Elara.', 'Forty-one cities, and I was over every one.'],
    rumi: ['He would have come in on three.', 'I kept your place in the song.'],
    zuri: ['The sun went down. It’s my turn.', 'You chase it. I only have to wait.'],
    veyra: ['That page was about me.', 'Look up. It’s all written there.'],
    tara: ['You taught me to stand. Thank you.', 'Eleven years on your gate. I was paying attention.'],
  },
}

/** Picked by how it ended, so it holds still while the screen is up. */
export function lastWord(g: Fight): string {
  if (g.result === null) return ''
  const winner = g.players[g.result]
  const lines = lastWords[winner.id][g.players[1 - g.result].id] ?? []
  // What she had left is as good as a coin toss. Not a scratch on her is the first line.
  return lines[(1000 - Math.round(winner.health)) % 2] ?? ''
}
