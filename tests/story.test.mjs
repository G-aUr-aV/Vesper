import test from 'node:test'
import assert from 'node:assert/strict'
import { eyes, lips } from '../src/render/face.ts'
import { Drama, pace } from '../src/drama.ts'
import { after, before, gestures, nearness, places, shots } from '../src/story.ts'
import { arenas, crown, venues } from '../src/arenas.ts'
import { counterpart, identities, opponents, star } from '../src/sim/moves.ts'

const scenes = function* () {
  for (const hero of identities) {
    for (const rival of opponents(hero)) {
      for (const arena of venues) yield [hero, rival, before(hero, rival, arena), 'before']
      yield [hero, rival, after(hero, rival), 'after']
    }
    yield [hero, star, before(hero, star, crown), 'before']
    yield [hero, star, after(hero, star), 'after']
  }
}
test('every pairing has something to say before and after, and only to each other', () => {
  const said = new Set()
  for (const [hero, rival, beats, when] of scenes()) {
    const name = `${hero} and ${rival}, ${when}`
    const talk = beats.filter((b) => b.who !== null)
    assert.ok(talk.length >= 2, name)
    assert.ok(new Set(talk.map((b) => b.who)).size === 2, name + ' takes two')
    for (const b of beats) {
      said.add(b.text)
      assert.ok(b.who === null || b.who === hero || b.who === rival, name)
      assert.ok(b.text.length > 1 && b.text.length <= 112, `${name}: ${b.text}`)
      assert.doesNotMatch(b.text, /['"—–]|\s{2}|^\s|\s$/, b.text)
      if (b.pose) assert.ok(gestures.includes(b.pose), name)
      if (b.reply?.pose) assert.ok(gestures.includes(b.reply.pose), name)
      if (b.shot) assert.ok(shots.includes(b.shot), name)
      for (const face of [b.face, b.reply?.face])
        if (face) assert.ok(eyes.includes(face[0]) && lips.includes(face[1]), String(face))
    }
    assert.ok(beats.length <= 9, name + ' is short')
  }
  assert.ok(said.size > 150, String(said.size))
})
test('the star comes nearer at every stop, and is gone on the roof', () => {
  const way = ['tide', 'summit', 'neon', 'shrine']
  for (let i = 1; i < way.length; i++) assert.ok(nearness[way[i]] > nearness[way[i - 1]])
  assert.equal(nearness.panorama, 0)
  assert.deepEqual(Object.keys(places).sort(), Object.keys(arenas).sort())
  for (const hero of identities) {
    const last = after(hero, counterpart(hero)).at(-1)
    assert.equal(last.who, null)
    assert.ok(last.omen > nearness.shrine)
    const other = opponents(hero).find((id) => id !== counterpart(hero))
    assert.ok(!after(hero, other).some((b) => b.omen))
  }
})
test('a scene reads itself out letter by letter and ends', () => {
  for (const [hero, rival, beats] of scenes()) {
    const play = new Drama(hero, rival, beats)
    let waited = 0
    while (!play.over) {
      const { text } = play.beat
      let time = 0
      while (!play.finished) {
        const was = play.said
        play.step(1 / 60)
        assert.ok(play.said >= was)
        time += 1 / 60
        assert.ok(time < text.length / pace + 3, text)
        for (const she of play.cast) assert.ok(she.loud >= 0 && she.loud <= 1)
      }
      assert.equal(play.said, text.length)
      waited++
      play.press()
    }
    assert.equal(waited, beats.length)
    assert.deepEqual(
      play.cast.map((she) => she.loud),
      [0, 0],
    )
  }
})
test('the first press finishes a line and the next one moves on', () => {
  const play = new Drama('kaia', 'elara', before('kaia', 'elara', 'panorama'))
  assert.equal(play.beat.who, null)
  assert.equal(play.speaker, null)
  play.step(0.1)
  assert.ok(!play.finished)
  play.press()
  assert.ok(play.finished)
  assert.equal(play.at, 0)
  play.press()
  assert.equal(play.at, 1)
  assert.equal(play.said, 0)
  assert.equal(play.speaker, 1)
})
test('only the one who talks moves her lips, and the other one hears her out', () => {
  const play = new Drama('kaia', 'elara', before('kaia', 'elara', 'panorama'))
  while (play.speaker === null) play.press()
  let loud = 0
  for (let i = 0; i < 40; i++) {
    play.step(1 / 60)
    loud = Math.max(loud, play.cast[1].loud)
    assert.equal(play.cast[0].loud, 0)
  }
  assert.ok(loud > 0.3)
  play.press()
  assert.equal(play.cast[1].loud, 0)
})
test('the one who lost is still catching her breath', () => {
  const play = new Drama('zuri', 'tara', after('zuri', 'tara'), 1)
  assert.ok(play.cast.some((she) => she.pose === 'tired') || play.beat.who === 'tara')
})
