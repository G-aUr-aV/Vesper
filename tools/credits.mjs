import { writeFileSync, readFileSync } from 'node:fs'
const head = [
  'VESPER  /  MIDNIGHT DISTRICT',
  '',
  'An original 3D fighting game. The rooftop, costumes, motion, music,',
  'effects, interface, and character designs were made for this project.',
  'The illustrated faces, jacket and sash prints, and Tokyo panoramas',
  'use original generated artwork. Face geometry, hair, clothing, the',
  'fighting platform and animation are authored for Vesper. The game',
  'uses a single unlit material per fighter.',
  '',
  readFileSync('LICENSE', 'utf8').trim(),
  '',
  'The rigged fighters adapt body geometry and skeleton proportions from',
  'HairSample_Female by VRoid Project (pixiv Inc.). The source file lists',
  'CC0. Both characters were restyled, resculpted, outfitted, rigged and',
  'animated separately for Vesper.',
  'https://vroid.pixiv.help/hc/en-us/articles/4402614652569',
  'https://handy.moe/3d/files/hair-sample-female.vrm',
  'https://creativecommons.org/publicdomain/zero/1.0/',
  '',
  'Three.js and fonts are distributed under the notices below.',
  '',
].join('\n')
const notices = new Set()
for (const dep of ['three', '@fontsource/anton', '@fontsource/barlow', '@fontsource/barlow-condensed']) {
  notices.add(readFileSync('node_modules/' + dep + '/LICENSE', 'utf8').trim())
}
writeFileSync('public/credits.txt', head + '\n' + [...notices].join('\n\n') + '\n')
