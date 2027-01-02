# Move lists

Every string and every strike in Vesper, with its numbers. This page is written by `npm run docs` from the same files the game plays by, and a test fails if the two ever disagree. For what the words mean, see [The game](Game.md#words-worth-knowing). For when to use what, see the [player’s guide](Guide.md).

**Jump to** [Kaia](#kaia) · [Elara](#elara) · [Rumi](#rumi) · [Zuri](#zuri) · [Veyra](#veyra) · [Tara](#tara) · [Vesper](#vesper)

## How to read it

Keys are the keyboard’s. The same buttons elsewhere:

|                   | First strike | Second strike | Low | Heavy | Arts | Guard | Dash  | Jump     |
| ----------------- | ------------ | ------------- | --- | ----- | ---- | ----- | ----- | -------- |
| **Keyboard**      | J            | K             | U   | I     | L    | Space | Shift | E        |
| **Second player** | 1            | 2             | 4   | 5     | 3    | 6     | 7     | 8        |
| **Controller**    | X            | Y             | A   | B     | RB   | LT    | RT    | Up       |
| **Touch**         | Jab          | Cross         | Low | Kick  | Arts | Guard | Dash  | Stick up |

On a phone some fighters have names of their own for the first, second and heavy buttons. → means toward your rival and ← away from her.

- **Strings** are measured on a rival who stands still, landed from the first hit to the last. Strings with an **L** need a full power bar. A full health bar is 1,600.
- **Height:** a standing guard stops high and mid, a low guard stops low and ducks high. A throw goes through a standing guard. Duck it, jump, hit first or break free.
- **Starts** is how many frames pass before the strike can land. A frame is a sixtieth of a second.
- **On hit** and **On guard** say how many frames sooner you can move than your rival. A minus means she moves first. A miss costs 6 to 12 frames more.
- **Damage** is one clean hit on its own. Later hits of a combo pay less, and counter-hits pay more.
- **Reach** is in metres, from one fighter’s center to the other’s.
- **Launches** sends her up for an air juggle. **Crumples** folds a rival who is caught in the middle of an attack. **Armored** walks through one high or mid blow while Tara’s trait is ready. **Your turn** means that whoever guards it gets to hit back first with **J**, or with **I** after a signature.

## Kaia

**Kickboxing · The Redshift**

- **Trait, Redshift:** Every clean hit stokes an ember. Each one adds power and pace.
- **Signature, Redline** (L): Redline drives through open space. Punish a missed kick from outside jab range.
- **Ultimate, Scarlet Rush** (Guard + L): Liver shot, Knee, Redline. 501 damage, 31% of a full health bar.

| String         | Keys        | Hits | Damage | Of a full bar |
| -------------- | ----------- | ---- | ------ | ------------- |
| **Ignition**   | J J K       | 3    | 248    | 16%           |
| **Backdraft**  | K J I       | 3    | 308    | 19%           |
| **Switchback** | U K J       | 3    | 258    | 16%           |
| **Overdrive**  | J K I L     | 4    | 438    | 27%           |
| **Afterburn**  | J J I J K   | 5    | 408    | 26%           |
| **Supernova**  | J J I J K L | 6    | 519    | 32%           |

| Strike      | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                                       |
| ----------- | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------------------- |
| Jab         | **J**                | High   | 7      | +4     | −5       | 46     | 1.05  | ·                                           |
| Cross       | **K**                | High   | 10     | +2     | −9       | 88     | 1.08  | Your turn                                   |
| Low kick    | **U**                | Low    | 11     | +1     | −10      | 71     | 1.22  | Your turn                                   |
| Roundhouse  | **I**                | High   | 13     | +2     | −12      | 116    | 1.29  | Your turn                                   |
| Redline     | **L**                | Mid    | 18     | Down   | −15      | 184    | 1.13  | Full bar, spends half, Your turn with **I** |
| Rising fist | → + **K**            | Mid    | 13     | Launch | −11      | 112    | 1.09  | Launches, Your turn                         |
| Knee        | → + **I**            | Mid    | 11     | +6     | −9       | 126    | 0.97  | Your turn                                   |
| Check hook  | ← + **J**            | High   | 11     | +4     | −9       | 89     | 1.16  | Crumples, Your turn                         |
| Reap        | ← + **U**            | Low    | 15     | Down   | −16      | 111    | 1.29  | Your turn                                   |
| Teep        | ← + **I**            | Mid    | 12     | +1     | −12      | 70     | 1.29  | Your turn                                   |
| Flashpoint  | Dash in, **I**       | Mid    | 14     | +3     | −12      | 128    | 1.19  | Crumples, Your turn                         |
| Cinder drop | Guard + **J**        | Throw  | 10     | Down   | ·        | 122    | 1.02  | Ground only                                 |
| Hammer fist | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                                           |
| Tiger knee  | Jump, **U** or **I** | Mid    | 8      | +6     | ·        | 119    | 1.06  | ·                                           |
| Liver shot  | In a string          | Mid    | 9      | +3     | −8       | 86     | 1.08  | Crumples                                    |

## Elara

**Taekwondo · The Afterglow**

- **Trait, Afterglow:** Kicks that land on the very tip of their reach hit much harder.
- **Signature, Moonfall** (L): Moonfall catches sidesteps at long range. Watch for opponents who duck the high spin.
- **Ultimate, Lunar Eclipse** (Guard + L): Side kick, Axe kick, Moonfall. 501 damage, 31% of a full health bar.

| String        | Keys        | Hits | Damage | Of a full bar |
| ------------- | ----------- | ---- | ------ | ------------- |
| **Blue hour** | J U I       | 3    | 210    | 13%           |
| **Crescent**  | U I I       | 3    | 274    | 17%           |
| **High tide** | J U U       | 3    | 206    | 13%           |
| **Eclipse**   | U I I L     | 4    | 470    | 29%           |
| **Nightfall** | J I J K I   | 5    | 337    | 21%           |
| **Blue nova** | J I J K I L | 6    | 487    | 30%           |

| Strike      | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                                       |
| ----------- | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------------------- |
| Jab         | **J**                | High   | 7      | +4     | −5       | 46     | 1.05  | ·                                           |
| Cross       | **K**                | High   | 10     | +2     | −9       | 88     | 1.08  | Your turn                                   |
| Low kick    | **U**                | Low    | 11     | +1     | −10      | 71     | 1.22  | Your turn                                   |
| Side kick   | **I**                | Mid    | 12     | +3     | −11      | 90     | 1.26  | Your turn                                   |
| Moonfall    | **L**                | High   | 21     | Down   | −17      | 254    | 1.36  | Full bar, spends half, Your turn with **I** |
| Sky arc     | → + **K**            | Mid    | 14     | Launch | −13      | 84     | 1.24  | Launches, Your turn                         |
| Axe kick    | → + **I**            | Mid    | 15     | +2     | −12      | 92     | 1.17  | Crumples, Your turn                         |
| Check hook  | ← + **J**            | High   | 11     | +4     | −9       | 89     | 1.16  | Crumples, Your turn                         |
| Reap        | ← + **U**            | Low    | 15     | Down   | −16      | 111    | 1.29  | Your turn                                   |
| Teep        | ← + **I**            | Mid    | 12     | +1     | −12      | 70     | 1.29  | Your turn                                   |
| Icebreaker  | Dash in, **I**       | Low    | 13     | −2     | −15      | 80     | 1.32  | Your turn                                   |
| Silk reaper | Guard + **J**        | Throw  | 10     | Down   | ·        | 119    | 1.02  | Ground only                                 |
| Hammer fist | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                                           |
| Starfall    | Jump, **U** or **I** | Mid    | 10     | +7     | ·        | 150    | 1.34  | ·                                           |
| Liver shot  | In a string          | Mid    | 9      | +3     | −8       | 86     | 1.08  | Crumples                                    |
| Roundhouse  | In a string          | High   | 13     | +2     | −12      | 116    | 1.29  | Your turn                                   |

## Rumi

**Peek-a-boo boxing · The Candy Comet**

- **Trait, Sugar step:** A step slips high attacks. The punch that follows it hits harder.
- **Signature, Heartbreaker** (L): Heartbreaker slips under highs and grabs as you wind up. Use it to get inside a jab.
- **Ultimate, Sugar Crash** (Guard + L): Flicker, Rib dig, Gazelle hook, Heartbreaker. 500 damage, 31% of a full health bar.

| String             | Keys        | Hits | Damage | Of a full bar |
| ------------------ | ----------- | ---- | ------ | ------------- |
| **One two low**    | J J U       | 3    | 198    | 12%           |
| **Spring load**    | J J U K     | 4    | 260    | 16%           |
| **Split decision** | K J I       | 3    | 256    | 16%           |
| **Bell ringer**    | K J I L     | 4    | 395    | 25%           |
| **Sugar high**     | U K J I K   | 5    | 338    | 21%           |
| **Punch drunk**    | U K J I K L | 6    | 422    | 26%           |

| Strike       | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                                       |
| ------------ | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------------------- |
| Flicker      | **J**                | High   | 7      | +2     | −6       | 54     | 1.08  | ·                                           |
| Piston       | **K**                | High   | 10     | +2     | −9       | 76     | 1.17  | Your turn                                   |
| Rib dig      | **U** · ← + **U**    | Low    | 13     | +3     | −8       | 78     | 1.20  | ·                                           |
| Overhand     | **I**                | Mid    | 13     | +2     | −13      | 118    | 1.19  | Crumples, Your turn                         |
| Heartbreaker | **L**                | Mid    | 16     | Down   | −16      | 180    | 1.09  | Full bar, spends half, Your turn with **I** |
| Corkscrew    | → + **K**            | Mid    | 12     | Launch | −12      | 80     | 1.05  | Launches, Your turn                         |
| Gazelle hook | → + **I**            | High   | 12     | +2     | −10      | 80     | 1.17  | Your turn                                   |
| Check hook   | ← + **J**            | High   | 11     | +4     | −9       | 89     | 1.16  | Crumples, Your turn                         |
| Liver shot   | ← + **I**            | Mid    | 9      | +3     | −8       | 86     | 1.08  | Crumples                                    |
| Dempsey roll | Dash in, **I**       | Mid    | 11     | +4     | −11      | 100    | 1.14  | Your turn                                   |
| Corner lift  | Guard + **J**        | Throw  | 10     | Down   | ·        | 125    | 1.02  | Ground only                                 |
| Hammer fist  | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                                           |
| Comet fist   | Jump, **U** or **I** | Mid    | 8      | +7     | ·        | 129    | 1.11  | ·                                           |

## Zuri

**Capoeira · The Sun Chaser**

- **Trait, Ginga:** Make a rival miss and your next strike lands as a crushing counter-hit.
- **Signature, Sunwheel** (L): Sunwheel vaults over lows and arcs across sidesteps. Time it against a sweep.
- **Ultimate, Solar Spiral** (Guard + L): Queixada, Armada, Sunwheel. 500 damage, 31% of a full health bar.

| String         | Keys        | Hits | Damage | Of a full bar |
| -------------- | ----------- | ---- | ------ | ------------- |
| **Roda**       | J K I       | 3    | 222    | 14%           |
| **Skyline**    | J U I       | 3    | 206    | 13%           |
| **Undertow**   | I U I       | 3    | 254    | 16%           |
| **Sun shower** | I U I L     | 4    | 371    | 23%           |
| **Boa volta**  | U I J U I   | 5    | 334    | 21%           |
| **Heliotrope** | U I J U I L | 6    | 424    | 27%           |

| Strike      | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                                       |
| ----------- | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------------------- |
| Galopante   | **J** · ← + **J**    | High   | 7      | +3     | −7       | 57     | 1.06  | ·                                           |
| Cabeçada    | **K**                | Mid    | 10     | +3     | −9       | 86     | 1.06  | Your turn                                   |
| Rasteira    | **U**                | Low    | 11     | +1     | −11      | 74     | 1.23  | Your turn                                   |
| Armada      | **I**                | High   | 14     | +2     | −12      | 100    | 1.24  | Crumples, Your turn                         |
| Sunwheel    | **L**                | Mid    | 21     | Down   | −17      | 152    | 1.40  | Full bar, spends half, Your turn with **I** |
| Parafuso    | → + **K**            | Mid    | 14     | Launch | −12      | 94     | 1.23  | Launches, Your turn                         |
| Ponteira    | → + **I**            | Mid    | 12     | +1     | −12      | 117    | 1.30  | Your turn                                   |
| Reap        | ← + **U**            | Low    | 15     | Down   | −16      | 111    | 1.29  | Your turn                                   |
| Queixada    | ← + **I**            | High   | 11     | +1     | −12      | 94     | 1.26  | Your turn                                   |
| Meia lua    | Dash in, **I**       | High   | 14     | +3     | −12      | 109    | 1.32  | Your turn                                   |
| Vingativa   | Guard + **J**        | Throw  | 10     | Down   | ·        | 127    | 1.02  | Ground only                                 |
| Hammer fist | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                                           |
| Air compass | Jump, **U** or **I** | Mid    | 10     | +6     | ·        | 81     | 1.28  | ·                                           |

## Veyra

**Baguazhang · The Night Archivist**

- **Trait, Petals:** Perfect guards and parries store petals. The next clean hit spends them all.
- **Signature, Glass reversal** (L): Glass reversal catches a high or mid strike during startup. Lows, throws and signatures beat it.
- **Ultimate, Black Iris** (Guard + L): Silk cut, Iris split, Thread needle, Glass reversal. 500 damage, 31% of a full health bar.

| String            | Keys        | Hits | Damage | Of a full bar |
| ----------------- | ----------- | ---- | ------ | ------------- |
| **Petal lift**    | J J K       | 3    | 237    | 15%           |
| **Loose thread**  | J K U       | 3    | 238    | 15%           |
| **Still water**   | K I J       | 3    | 278    | 17%           |
| **Obsidian**      | K I J L     | 4    | 404    | 25%           |
| **Infinity knot** | I J K U K   | 5    | 394    | 25%           |
| **Looking glass** | I J K U K L | 6    | 491    | 31%           |

| Strike         | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                                       |
| -------------- | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------------------- |
| Silk cut       | **J**                | High   | 7      | +3     | −6       | 57     | 1.08  | ·                                           |
| Orchid palm    | **K**                | Mid    | 10     | +3     | −9       | 86     | 1.13  | Your turn                                   |
| Lotus rake     | **U**                | Low    | 11     | 0      | −11      | 82     | 1.20  | Your turn                                   |
| Willow heel    | **I** · ← + **I**    | Mid    | 12     | +3     | −12      | 108    | 1.24  | Your turn                                   |
| Glass reversal | **L**                | Mid    | 19     | Down   | −16      | 164    | 1.16  | Full bar, spends half, Your turn with **I** |
| Fan rise       | → + **K**            | Mid    | 13     | Launch | −12      | 104    | 1.13  | Launches, Your turn                         |
| Iris split     | → + **I**            | High   | 13     | +3     | −11      | 116    | 1.29  | Your turn                                   |
| Thread needle  | ← + **J**            | High   | 11     | −1     | −13      | 99     | 1.10  | Crumples, Your turn                         |
| Silk reel      | ← + **U**            | Low    | 15     | Down   | −15      | 119    | 1.24  | Your turn                                   |
| Ink spiral     | Dash in, **I**       | Mid    | 13     | +3     | −12      | 116    | 1.17  | Crumples, Your turn                         |
| Silk knot      | Guard + **J**        | Throw  | 10     | Down   | ·        | 117    | 1.02  | Ground only                                 |
| Hammer fist    | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                                           |
| Falling thorn  | Jump, **U** or **I** | Mid    | 9      | +8     | ·        | 108    | 1.16  | ·                                           |

## Tara

**Kalaripayattu · The Last Sentinel**

- **Trait, Bastion:** Once her heavy strikes are moving, they walk through one blow. Lows, throws and signatures go straight through.
- **Signature, Citadel** (L): Citadel breaks a held guard in one hit. Commit when your rival is too late to step aside or parry.
- **Ultimate, Temple Quake** (Guard + L): Horn elbow, White tusk, Citadel. 500 damage, 31% of a full health bar.

| String          | Keys        | Hits | Damage | Of a full bar |
| --------------- | ----------- | ---- | ------ | ------------- |
| **Twin claws**  | J J I       | 3    | 259    | 16%           |
| **Sky tusk**    | J K I       | 3    | 222    | 14%           |
| **Broken step** | I K U       | 3    | 288    | 18%           |
| **Gatecrash**   | I K U L     | 4    | 407    | 25%           |
| **Lion march**  | K U K J I   | 5    | 406    | 25%           |
| **Monsoon**     | K U K J I L | 6    | 497    | 31%           |

| Strike       | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                          |
| ------------ | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------ |
| Tiger paw    | **J**                | High   | 7      | +3     | −7       | 57     | 1.08  | ·                              |
| Horn elbow   | **K**                | Mid    | 11     | 0      | −12      | 92     | 1.00  | Armored, Your turn             |
| Ankle cut    | **U**                | Low    | 11     | −1     | −13      | 78     | 1.22  | Your turn                      |
| Sickle heel  | **I**                | High   | 14     | +3     | −12      | 103    | 1.31  | Your turn                      |
| Citadel      | **L**                | Mid    | 22     | Down   | Breaks   | 155    | 1.10  | Armored, Full bar, spends half |
| White tusk   | → + **K**            | Mid    | 14     | Launch | −12      | 93     | 1.21  | Launches, Armored, Your turn   |
| Bear maul    | → + **I**            | Mid    | 14     | +1     | −14      | 130    | 1.11  | Crumples, Armored, Your turn   |
| Talon rake   | ← + **J**            | High   | 11     | +2     | −10      | 98     | 1.11  | Your turn                      |
| Earth step   | ← + **U**            | Low    | 14     | +1     | −14      | 116    | 1.16  | Your turn                      |
| Teep         | ← + **I**            | Mid    | 12     | +1     | −12      | 70     | 1.29  | Your turn                      |
| Gate ram     | Dash in, **I**       | Mid    | 15     | +2     | −15      | 145    | 1.02  | Crumples, Armored, Your turn   |
| Pillar fall  | Guard + **J**        | Throw  | 10     | Down   | ·        | 142    | 1.02  | Ground only                    |
| Hammer fist  | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                              |
| Panther fall | Jump, **U** or **I** | Mid    | 9      | +7     | ·        | 113    | 1.25  | ·                              |

## Vesper

_The last opponent. You meet her at the end of Arcade, and nobody can pick her._

**Every school · The Evening Star**

- **Trait, Afterlight:** At half health she puts the sky out. From then on her clean hits land twice.
- **Signature, Nightfall** (L): Nightfall lands all around her. Guard it or back away, because a side step stays inside it.
- **Ultimate, Every Last Round** (Guard + L): Redline, Moonfall, Heartbreaker, Sunwheel, Glass reversal, Citadel, Nightfall. 529 damage, 33% of a full health bar.

| String            | Keys      | Hits | Damage | Of a full bar |
| ----------------- | --------- | ---- | ------ | ------------- |
| **First light**   | J J K     | 3    | 218    | 14%           |
| **Golden hour**   | J K I     | 3    | 217    | 14%           |
| **Long shadow**   | K J I     | 3    | 261    | 16%           |
| **Blue hour**     | I I K     | 3    | 287    | 18%           |
| **Dead of night** | I I K L   | 4    | 438    | 27%           |
| **Small hours**   | J J K I L | 5    | 430    | 27%           |

| Strike        | How                  | Height | Starts | On hit | On guard | Damage | Reach | Notes                                       |
| ------------- | -------------------- | ------ | ------ | ------ | -------- | ------ | ----- | ------------------------------------------- |
| Silk cut      | **J**                | High   | 7      | +3     | −6       | 57     | 1.08  | ·                                           |
| Cross         | **K**                | High   | 10     | +2     | −9       | 88     | 1.08  | Your turn                                   |
| Eventide      | **U**                | Low    | 13     | +1     | −11      | 84     | 1.42  | Your turn                                   |
| Queixada      | **I**                | High   | 11     | +1     | −12      | 94     | 1.26  | Your turn                                   |
| Nightfall     | **L**                | Mid    | 25     | Down   | −21      | 196    | 1.60  | Full bar, spends half, Your turn with **I** |
| Moonrise      | → + **K**            | Mid    | 14     | Launch | −14      | 104    | 1.17  | Launches, Your turn                         |
| Ponteira      | → + **I**            | Mid    | 12     | +1     | −12      | 117    | 1.30  | Your turn                                   |
| Thread needle | ← + **J**            | High   | 11     | −1     | −13      | 99     | 1.10  | Crumples, Your turn                         |
| Silk reel     | ← + **U**            | Low    | 15     | Down   | −15      | 119    | 1.24  | Your turn                                   |
| Willow heel   | ← + **I**            | Mid    | 12     | +3     | −12      | 108    | 1.24  | Your turn                                   |
| Comet         | Dash in, **I**       | Mid    | 17     | 0      | −16      | 124    | 1.40  | Your turn                                   |
| Event horizon | Guard + **J**        | Throw  | 10     | Down   | ·        | 126    | 1.02  | Ground only                                 |
| Hammer fist   | Jump, **J** or **K** | Mid    | 7      | +4     | ·        | 78     | 1.11  | ·                                           |
| Starfall      | Jump, **U** or **I** | Mid    | 10     | +7     | ·        | 150    | 1.34  | ·                                           |
| Check hook    | In a string          | High   | 11     | +4     | −9       | 89     | 1.16  | Crumples, Your turn                         |
| Side kick     | In a string          | Mid    | 12     | +3     | −11      | 90     | 1.26  | Your turn                                   |
| Gazelle hook  | In a string          | High   | 12     | +2     | −10      | 80     | 1.17  | Your turn                                   |
| Axe kick      | In a string          | Mid    | 15     | +2     | −12      | 92     | 1.17  | Crumples, Your turn                         |
| Horn elbow    | In a string          | Mid    | 11     | 0      | −12      | 92     | 1.00  | Armored, Your turn                          |
| Armada        | In a string          | High   | 14     | +2     | −12      | 100    | 1.24  | Crumples, Your turn                         |
| Iris split    | In a string          | High   | 13     | +3     | −11      | 116    | 1.29  | Your turn                                   |
| Overhand      | In a string          | Mid    | 13     | +2     | −13      | 118    | 1.19  | Crumples, Your turn                         |
| Sickle heel   | In a string          | High   | 14     | +3     | −12      | 103    | 1.31  | Your turn                                   |
