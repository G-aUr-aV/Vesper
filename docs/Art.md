# Vesper artwork

The original images below were generated with the built-in image tool. Its prompts are reproduced here for the art handoff. The source archive includes the actual images. Running the game does not call an image service.

The faces in `duo.png` and `challengers.png` supply textures for three-dimensional heads. Each head has separate modeled hair, earrings and accessories. `insignia.png` combines a tiger, a crane, flame panels and feathers. `tools/badges.mjs` draws the silk prints for Rumi, Zuri, Veyra and Tara. `tools/challengers.py` builds the geometry around their faces, including Rumi’s twisted knots, Zuri’s coils and head scarf, Veyra’s butterfly pins and Tara’s plait. `tools/atlas.mjs` packs these images, the custom hair panels and boot tread. The sunset and nightfall pictures become a single wraparound panorama in `tools/district.mjs`. See [Development](Development.md) for regeneration steps.

## .studio/duo.png

```text
Produce a single wide 2:1 production art sheet, exactly two square panels side by side, each an EXTREME CLOSEUP of an original anime action heroine's face, perfectly frontal, straight-on at eye level, symmetrical, evenly lit. Clean detailed modern premium Japanese game key art, beautiful hand-inked 2D faces, crisp fine variable linework, a few precise flat cel hair shadows, warm soft blush, distinctive elegantly winged dark eyelashes and intricately painted luminous jewel irises with white catchlights and a darker upper rim. Both adult women aged 24-26, soft feminine cheek contours, delicate tapered jaw, expressive subtly arched brows and a tiny simplified anime nose, small softly tinted mouth with relaxed confident closed-lip half smile. Bright watchful eyes looking directly at us. Aspect is an exact 2:1 double square. The image is used to texture facial skin on two 3D models. Critical framing: fill each square with the bare face from forehead at the top edge to just below the point of the chin at the bottom edge. The chin is about 94% of the way down. The full width of both faces from left ear to right ear fills each panel. Heads at the exact SAME scale aligned eye to eye. Hair on top is cropped off. NO bangs, NO hair strands overlapping any part of the skin, exposed brows and entire forehead, hair tightly slicked backwards outside the face. No strong directional light or cast shadows.
LEFT half at 25%: KAIA, charismatic adult kickboxer, glowing honey peach-tan complexion, dark espresso hair brushed back, deep wine black lashes with a warm red crease, captivating large flame amber-gold eyes, thin expressive warm dark eyebrows. Two small angular vermilion lightning stripes on her outer cheek on the viewer's RIGHT side only, like sporty red face paint. Playful fierce confidence.
RIGHT half at 75%: ELARA, reserved and graceful adult martial artist, pale neutral ivory skin with cool pink tint to cheeks, pearl-silver hair brushed back, saturated sapphire blue to turquoise jewel eyes with elegant dark blue upper lashes, fine cool grey eyebrows, one tiny beauty mark below her eye on viewer's LEFT cheek, and a serene thoughtful expression.
No text or marks, no panel dividers, no borders, no logos, no accessories or clothing visible. No realism, no 3D rendering, no chibi, no children, no hard scowl. Emphasis on gorgeous anime eyes with exquisite detail, smooth clean warm cheek color and a beautiful face design that reads up close and from a distance.
```

## .studio/challengers.png

```text
Create a new perfectly square high-resolution game production 2x2 texture atlas. FOUR equally sized square panels in a tight seamless 2 by 2 grid. Each square a perfect FRONTAL, ORTHOGRAPHIC EXTREME CLOSE-UP of a completely different original adult anime fighting game woman's bare face. Uniform premium contemporary Japanese anime key art. Elegant sharp bold linework, exquisite painted multicolor iris patterns and small glossy catchlights, expressive winged eyelashes, tiny shaped noses, beautiful shaped brows, detailed glints on softly tinted lips, refined flat graphic cel shadows and delicate blush. All four strike a unique composed fighter expression, eyes open looking directly forward, lips closed. Every woman is an adult aged 24-30. Flat frontal illumination, evenly bright, no dramatic shading. UV map reference for texturing 3D heads.
VERY IMPORTANT sizing for EACH quadrant: crop in so tight face fills entire square from temple to temple, just slivers of ears visible at sides. Forehead hairline touches the top border. Tip of chin just touches the bottom border. Eyes at 42 percent height and 27 and 73 percent horizontal. Nose tip at 67 percent, mouth at 80. Zero head tilt. Only faces. Hair completely slicked back, absolutely NO bangs or locks crossing forehead, absolutely bare brows and cheeks. Zero clothing, neck or shoulders in shot. No frames, borders, dividers or padding.
Top left RUMI, cute adult pink-haired boxer. Warm ivory peach complexion, strawberry pink eyebrows, a very few freckles across her nose, playful cheeky closed smile, extra bright round jeweled large raspberry and honey ombre eyes, small red heart stamp high on one cheek under her left eye.
Top right ZURI, radiant Afro-Brazilian capoeira champion with rich deep warm brown skin, black espresso eyebrows, gorgeous vivid luminous spring green and gold eyes, confident slightly asymmetrical smile, two small bright ivory-white painted horizontal strokes high on one cheek only. Dark hair.
Bottom left VEYRA, cool pale lavender ivory complexion, long narrow amethyst eyes with vivid violet violet-purple cat liner, sharp black brows, deep plum-black hair, dark wine lower lip, enigmatic serious expression, a tiny purple four-pointed diamond star high on one cheek.
Bottom right TARA, Indian martial artist. Rich medium golden caramel brown skin, intense molten copper gold eyes with kohl accents, strong elegant black brows, a small central scarlet red diamond-shaped bindi above brow line. Dark hair. Calm, fearless expression of quiet pride.
No text, lettering or UI, no jewelry. All four faces exactly the same scale. The four clear distinct faces ARE the whole image.
```

## .studio/insignia.png

```text
A production TEXTURE ATLAS for two original anime fighting game costumes. One perfectly square graphic sheet with EXACTLY 4 equal square screen-printed Japanese sportswear graphics arranged 2 by 2, quadrant boundaries exactly halfway, zero whitespace or dividers. Full bleed at every edge. These are the actual flat artwork textures, NOT fabric photographs, NOT garments or mockups. Use strong high-contrast flat vector cel colors in broad areas, bold dark indigo ink linework and an athletic, modern graphic design style. Sophisticated, graphic, elegant powerful silhouettes readable on a tiny racing jacket. No text, no numbers, no lettering. No cloth, no fabric grain or fold, no embroidery.
TOP LEFT: a large single snarling golden tiger HEAD looking left in carved ivory, athletic deep navy and orange-gold ink, an expressive original mascot roaring in 3/4 profile, with two simple long ivory Japanese swirling windbars on a vivid SOLID SCARLET VERMILION red background. Tiger head fills middle 60 percent of this square with generous scarlet background to all four sides.
TOP RIGHT: a bold, graphic, dramatic motif of three tapered curved racing flames in vibrant vermilion, cadmium orange and blazing yellow with ivory edges. Rise upward diagonally from bottom left to upper right, reaching 3/4 up on a flat rich dark reddish navy background. Large simple angular flame shapes and diagonal cutouts.
BOTTOM LEFT: a striking leaping white and sky-blue Japanese crane with its two beautiful wide arcing wings spread in flight in front of a simple pale gold moon in the sky. Elegant graphic irregular silhouettes, two small sweeping Japanese cloud strokes. Solid vivid cobalt blue background, ample cobalt edges on all sides.
BOTTOM RIGHT: several huge sharp sweeping white, frost blue and cobalt feathers, stylized as white and cyan wind-swept slashing shapes that recall the crane's wing. Broad white areas in lower half and rich dark sapphire blue across upper third. No red on bottom two squares except tiny red spot on crane's head.
Aim for visually iconic, thick graphic shapes, vivid clean colors and lots of negative space. Match the bold masculine and feminine pop of a hand inked action anime. No gradients. No 3D. Entire image an unframed clean 2x2 texture atlas except for NOTHING ELSE.
```

## .studio/sunset.png

```text
An extremely wide 3:1 panorama of a vibrant modern original Japanese illustrated anime fighting game stage background. AAA hand painted 2D animated film background plate. Rooftop-height distant view over a futuristic Tokyo-inspired city wrapped around a bay at the exact instant of a spectacular apricot, rose and violet sunset. A gigantic pale warm sun disk centered at x=50%, above a far dark jagged mountain ridge, in soft radiant cream, flanked by distant tiny wispy clouds. Tall blue-violet and deep purple clouds catch intense tangerine-pink edges high in the sky. A scarlet slender needle broadcast tower at x=66%, its spire reaching nearly to top edge and bristled with geometric white details. Countless small navy-purple buildings with delicate peach lit edges receding into pink haze. Tiny streaks of headlights and far lit windows. Some skyline architecture on either side. Nothing closer than a hundred meters. It must look like a clean anime drawing with immaculate shapes and brilliant evocative colors, transportive, clear elegant graphic simplicity, exquisite art direction. Dark saturated blue-violet silhouettes of buildings in lower third. Clear open lighter sky in middle third. The line of the distant hills should lie 57% down the image. Lower half from 60% down filled to the bottom with city. Upper 40% sky and clouds. Very wide widescreen landscape, distant view, level horizontal perspective. No text, no lettering, no kanji, no UI, no fighters, no foreground platform or floor, no humans, no railings, no framing or borders. No photography or 3D rendering. No lens flares.
```

## .studio/nightfall.png

```text
EXTRA WIDE 3:1 Panoramic background painting of a cityscape in the just-after-sunset blue hour. Gorgeous vibrant premium Japanese anime scenery in the style of a high-end 2D animated film, graphic hand painted dark ink edges and bold cel colors. Fully original. Looking out from a very high rooftop over a distant enormous futuristic Tokyo-inspired CITY and harbor. At 50 percent distance from the top, quiet pastel violet-pink band of light separates the electric purple darkening indigo sky lit by a small paper-thin warm ivory crescent moon at middle x=52%, y=40%, and the low far mountains, a thin line 60% of the way down. Hot pink sunset light still along the sides and lower clouds, crisp dark periwinkle and violet clouds rimmed with bright fuchsia and streaks of pink. A glowing cable-stayed bridge with two very graphic tall spires lit up in icy blue across the distant bay, surrounded by luminous windows of navy-blue high rises and a distant sparkling skyline. Several groups of medium towers rising on the left and right sides of the picture, with delicate lilac accents, hints of neon cyan offices and white night lights. Far buildings recede into the pink haze, feeling of speed and romance. Gorgeous line art. The sky is clean behind the moon. Precise horizontal level camera and horizon. No foreground surface at all, the bottom edge of the picture is the dark indigo city buildings with only small window lights. No text, logos, sun, people or UI. No floor or foreground at any point. No bright flares or effects. 2D illustrated game environment art, no 3D or realism.
```

## Additional arenas

Each of these four original paintings came from one request to the built-in image tool. Each request combined the shared opening, the corresponding landscape brief and the shared closing below. The PNG files in `.studio/` are the production masters.

After installing the project dependencies, run `node tools/horizons.mjs` from the repository root. It builds each 724-pixel-tall WebP panorama in `public/art/` and all five 360 × 144 arena thumbnails, including the original sunset view. The script chooses a path of similar colors through the overlapping edges and feathers the join. The per-image overlap preserves the linework of nearby branches and architecture. The renderer can wrap the resulting texture in either direction.

### Shared opening

```text
Create ONE original, full-bleed 3:1 ULTRAWIDE horizontal landscape artwork as wide as possible, a single cinematic vista wallpaper. Premium contemporary anime feature-film hand-painted background plate for a beautiful cel-shaded 3D fighting game, looking outward from an elevated arena at the scenery BEYOND it. No arena visible. Crisp ink edges and refined sculpted cel-paint shapes with subtle gradients, exquisite tiny details gathered into large readable forms, dramatic atmospheric depth and luminous color, confident refined production background painting, absolutely sharp and clean at game resolution.
```

### .studio/shrine.png

```text
A violet moonlit lakeside shrine, seen from up high across a mirror-calm flooded valley. Hero motif: a crisp perfectly round silvery glowing FULL MOON centered exactly in the middle of the image (x 50%, y 47%), diameter 29% of the image height, casting a lunar path over a misty lavender lake. One stately vermilion torii gate with a traditional dark curved cap and braided rope rises out of the water slightly left (x 31%); a small jewel-like five story pagoda with warm lit windows nestled among purple pine ridges at x 68%, receding mountain islands. Dainty groups of floating amber paper lanterns with long warm reflected highlights skim the bottom of the lake. A few petals. Delicate lavender-pink sakura boughs and dark foliage near the outer quarters frame the lake, far edges recede into dark indigo pine shapes. Cinematic violet and indigo skies with cobalt brush-shaped clouds crossing below the moon, pinprick stars. Magical, cool and quietly electric chiaroscuro. Preserve calm luminous negative space near center.
```

### .studio/neon.png

```text
Deep midnight adjacent city block viewed from a high urban rooftop across the street. Immersive anime rail district after rain, cobalt shadows, electric cyan highlights with vivid hot pink and a few tangerine lights. One graceful elevated rail viaduct with a sleek teal commuter train and tiny warmly lit windows curves panoramically across the lower center into the city's depth, at about y 60% from top. Punchy, sharply inked, irregular low-rise buildings bundled in cables and neon pictogram signs in the outer quarters at left and right. One enormous vivid pink circular koi fish silhouette sign at x 30%, y 48% and one small electric cyan diamond shaped lightning sign on an opposing rooftop. Distant center skyline of taller ultramodern glass towers fading into a quieter luminous blue atmospheric haze with an elegant softly glowing central spire and streaks of stylized indigo clouds. An original neon city that feels alive. Signs are pure graphic icons ONLY. No alphabet or lettering. Edges fade towards deep ultramarine building silhouettes. Keep the middle airy and legible.
```

### .studio/summit.png

```text
A crisp late-winter dawn in an alpine mountain monastery high above an ocean of billowing low-altitude clouds. Breathtaking, pristine blue-sky panorama. The hero is a bold sculptural snow-covered, craggy pyramidal peak just left of center (x 46%, summit y 35%), gilded with a streak of peach sunlight on one side while the broader face is in luminous glacier-blue shadow. Atmospheric layered rows of smaller white distant peaks standing clear against a bright azure sky streaked with slender, elegant, windswept cirrus clouds. In the right third (x 68%, y 53%) an exquisite vermilion mountain temple of stacked roofs and sculpted dark teal upturned eaves laden with thick snow, perched on the edge of a rocky isolated cliff with a handful of snow-tipped pines, warm yellow windows, a pair of windswept red streamers. Dark icy blue snow-draped fir silhouettes only in lower outer quarters. Sharp crystalline air, premium painterly anime background, quiet scale and a feeling of altitude. The lower center is a serene misty blue cloud bank.
```

### .studio/tide.png

```text
A tropical crescent cove, warm golden-hour evening seen from a raised bluff overlooking a brilliantly turquoise, jade and aquamarine ocean. The hero motif is a blazing warm ivory setting sun at x 52%, y 44% (diameter 17% of the frame height) descending towards a perfectly level sea horizon at y 54%, making a dazzling path of dancing short broken pale-gold highlights on the lagoon. Huge dramatic apricot and flamingo billowing cumulus clouds kissed with lilac shadows towering in a luminous sky of honey, tangerine and soft mint. A pair of palm-covered turquoise volcanic islets, one at x 34%, spatially layered further into the mist. Two tiny elegant lateen sailboats silhouetted in peach haze. Silky pale aqua breakers with fine white foam rolling towards a small ivory sand cove on the lower right. Gracefully arching dark teal coconut palms bending into the image from the outer quarters (around x 23% & 77%) frame the scene. Lush broad leaf flora in the very bottom corners. Bright summer air, warm and alive. Clean open center, graphic clarity.
```

### Shared closing

```text
Wide, level, straight-on view. The hero motif sits in the MIDDLE of the total image, leaving generous sky above, because the upper strip and extreme left and right get cropped during gameplay. Keep leftmost and rightmost 6 percent similar in color and horizon with subdued detail for panoramic tiling. Only the seamless scenery, extending to all four edges. No human figures or fighters, no text or lettering of any kind, no signature, logo, label, border, black bars, no HUD, no game interface, no montage, no arena platform or stage floor, no nearby ground or railing, no lens flare. This is a single original landscape, aspect ratio 3:1.
```
