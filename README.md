# lobby

The arcade's front page, and the home of `jamma`, the script every game loads.

What both do is written down in the arcade repository, in
[`docs/api.md`](https://github.com/regal-beagle-dev/arcade/blob/main/docs/api.md). That page
is the contract: it changes first, and this code follows. How they are built, and in what
order, is in [Lobby and jamma: architecture](https://claude.ai/artifact/Nt5H7wWzwubp9Xq4BAivNg).

## What works so far

- The lobby, at `/`, is the shelf of games. It reads the arcade's list, `/games.json`, and
  then each game's own `/play/<game>/arcade.json` for its title and picture. A game opens at
  `/play/<game>/`. A game that says nothing about itself is still on the shelf, under its
  folder's name. Picking a player happens in each game, so the shelf doesn't ask. A link at
  the top, with the players' faces on it, leads to their page.
- The arcade is light, however the device is set. A button at the foot of the shelf makes
  it dark on that device, or light again, and the choice is kept there. `jamma` puts the
  same look on every game.
- A game's picture sits straight on its card. Its corners are its own, with nothing drawn
  behind them.
- The players, at `/players`: everyone in the group, drawn, and a box to add someone. A new
  player types their name, presses "Begin", and is made with a starting look out of what
  is free, and the browser's time zone. Anyone at home can add one.
- A player's dressing room, at `/players/<player>`. The player stands on one side, and
  beside them is a rack for each slot: skin, hair, face, top, bottom, shoes, hat, glasses,
  belt and something to hold.
  - A tile shows the player wearing that choice, and picking it wears it. "Nothing" takes
    it off, where a slot can go empty: a body, a face and clothes can't.
  - Colors sit under the rack, and "Any color" opens the browser's own picker.
  - The body's rack is two sliders in place of tiles. "How tall" runs from Small to Tall,
    which are children's heights, and "How wide" from thinner to chunkier. "Taller, for
    grown-ups" asks for a grown-up's PIN, and then the slider goes on past Tall until the
    page is left. A player who is taller than Tall has a slider that won't move until a
    PIN again, so no kid shrinks a parent or outgrows one. How wide has no lock.
  - Under the sliders is the number the player likes on a shirt, from 0 to 99, with a
    jersey beside it that shows it. A game that gives its players numbered shirts puts
    theirs on it. "No number" takes it away again.
  - "Surprise me" is a new outfit out of what the player can wear, on the same body.
  - Every change shows at once and is saved a moment later, as the whole avatar. There is
    no Save button, so the page says "Saved! Your avatar is safe." each time. If a change
    can't be saved, it says so instead and offers to try again.
  - "Back to the arcade" is a button, on this page and on the players' page.
  - An item that isn't free is shown locked, after the free ones, until the player has it:
    conduit lists what each player has won or been given. A locked item that a game on the
    shelf awards says so on its tile, "Win it in Keepy Uppy: Reach 10 bumps", from that
    game's `arcade.json`.
  - Something a grown-up gave, or something won on another computer, gets the "You
    unlocked" card the next time the dressing room opens, with the grown-up's note.
  - The player's points show under them. An item they have enough points for has no lock
    and shows its cost. Picking it asks once, "Buy the Belt? It costs 20 points. You will
    have 1 left.", because a purchase can't be undone. Bought, it goes straight on.
- The page for grown-ups, at `/grown-ups`, behind a PIN. The shelf links to it, with a
  gear, and a game links to `/grown-ups#<game>`, which opens on that game and leads back
  to it.
  - A PIN is one admin's, set on conduit's admin page. The page keeps it only while it is
    open, and "Lock" forgets it. A wrong one, and being locked out after too many, are said
    in a sentence.
  - It has three parts, and opens on the first. "Learning" is the math facts each player
    practices, under a heading for each skill: on or off, how big the numbers get, and
    which times tables. Above them is how questions are asked: read aloud, timed or not,
    and with two, three or four answers. Counting is there for the youngest, and ships off.
    "Points and prizes" is what playing pays and what each item costs, for everyone.
    "Games" has each game that declares settings in its `arcade.json`.
    `/grown-ups#learning`, `#points` and `#<game>` open on that part.
  - Learning and a game's settings are for everyone, or for one player: a row of faces
    picks who. A player's own value wins over everyone's, and its tile says "Only for" them
    and what everyone has. "Put everything back" clears what was set in that one place.
  - A number has less and more on either side and can be typed. A choice is a row of
    buttons, and several of a set, such as times tables, are buttons that are on or off.
    What a grown-up changed has a colored edge.
  - A change is saved as it is made. A run of presses, on plus or on several tables, is
    saved once, a moment after the last. A number that doesn't fit goes back to what it
    was. "Put back" returns a setting to what is underneath it.
  - conduit keeps only what differs from what is underneath, so a setting back at its
    default, or a player's back at everyone's, is sent as `null`. The dressing room charges
    a changed cost the next time it opens.
- What the device is still holding, at `/unsent`. The shelf links to it only when there is
  something to show.
  - **Whose game was it?** A run played with nobody picked is listed with its game, when it
    was played and how it ended. Picking a name, and then confirming it, gives the run to
    that player: it gets a session of theirs from the moment it started, and is sent with
    its events. Results are kept for good and a run can't be taken back, which is why the
    name is confirmed. A game given away while it is still being played is whole once it
    ends.
  - **Waiting to be sent** counts what is only waiting for the arcade to be reachable, with
    a button to try now.
  - **The arcade wouldn't take these** lists what conduit refused, with its reason.
  - **Keep a copy** downloads everything held as a JSON file: the device's id, and each
    write as it would have been sent. It is for a computer that can't reach the arcade
    again.
- `jamma`, at `/jamma.js`, is a module a game can import.
- The device store. Opening the lobby, or any game that loads `jamma`, joins the device to
  the arcade under an id it made itself, and sends whatever the device is holding. A write
  goes into the browser's IndexedDB before it is sent, and is forgotten only once conduit
  has it. With no connection it waits, and is sent when the connection is back or a page is
  next opened. One that conduit refuses for good is kept, marked with conduit's reason.
- Who is playing. A game's main menu lists `jamma.players()` and calls `jamma.pick(player)`,
  which starts a session. `jamma.player()` says who is playing, `jamma.stop()` ends the
  session, and after 30 minutes with no key press, click or tap `jamma` ends it itself and
  calls the function the game gave `jamma.onIdle`. All of it works with no connection, from
  the device's own copy of the players, and the session is sent when it can be.
- Runs and events. `jamma.start({ version })` starts a run, in the session of whoever is
  playing, for the game named in the page's address, `/play/<game>/`. On the run, `level`,
  `ask` and `finish` record what happens, and on a question, `pick` and `timeUp`. `jamma`
  numbers the events, stamps the time on each, counts the tries at a question, and times each
  answer from the moment the question was asked, leaving out any time the page was hidden.
  Each event is written to the device as it happens, and a run's events are sent together,
  up to a hundred in a call.
  - Once a question is answered right, or its time is up, it is over: another click on it is
    not another try. After `finish`, nothing more is recorded on that run.
  - A run started with nobody picked is kept on the device, with its events, and not sent.
    The lobby will ask whose game it was.
  - On a page that isn't at `/play/<game>/`, `start` gives a run that records nothing.
- Saves. `jamma.save(data)` keeps a new version of the save for whoever is playing, in this
  game, and `jamma.load()` gives back the newest, or `null`. The device keeps a copy of the
  newest save it knows of, so both work with no connection, and `load` answers with whichever
  is newer, conduit's or the copy.
  - `load` waits up to five seconds for conduit when the device has a copy, and for conduit's
    answer when it has none, rather than guess that there is no save.
  - `jamma.loadFor(player)` reads the save of anybody else in the arcade the same way, for
    a game that puts a brother or a sister on the player's side. It only reads: nothing is
    ever saved in another player's name.
  - With nobody picked, a save stays on that device, and `load` gives it back there. It is
    never sent.
  - A save conduit refuses, such as one over 64 KB, is kept on the device with the reason.
    It still loads there, and nowhere else.

- Avatars. A player's `avatar` says what they wear: an item in a slot, and a color where
  they chose one. `jamma.avatar(player)` gives a game an element that draws them, which the
  game puts on its page and sizes. `await jamma.avatarUrl(player)` gives the same picture as
  an image's address, for a game that draws on a canvas or runs in an engine. A game never
  reads the avatar itself, so every game shows the same character.
  - Everything is drawn in code, as SVG, to one rig: `jamma/avatar/rig.ts` is the canvas,
    the parts of the body, its joints and the order of the slots, and every item is drawn to
    fit the character standing at rest.
  - `jamma/avatar/items.json` is the list of items: each one's id, name and cost in points.
    A cost of 0 is free to everyone, and `null` can only be won or given. One marked
    `"hidden": true` ships out of sight: the dressing room doesn't offer it until a grown-up
    shows it, though a player who has it still sees it. The lobby serves that file as
    `/avatar/items.json`. How each item is drawn is in `jamma/avatar/items/`, under the same
    id.
  - The picture is drawn a group at a time, back to front: what hangs behind, each leg, each
    arm, the trunk, the head, and what the hand holds. Within a group the slots go in the
    rig's order: socks over the legs and under the shoes, shoes under the trousers. A boot
    marked `overTrousers` is drawn after them.
  - An item's `front` is on its slot's own part of the body. What it puts on a limb is in
    `parts`, a piece for each length: a sleeve on the upper arm and one on the forearm. A
    piece is an outline and a fill, and a limb's outlines are all drawn before its fills, so
    an elbow or a knee has no line across it however it bends.
  - The eyes are a slot, `iris`: a shape, and a color. A face says only that its eyes are
    open, with `{eyeL}` and `{eyeR}`, and the player's own are drawn there. Everybody has a
    nose, a slot too, drawn in the player's own skin. Everything on a face is wrapped in
    `onFace`, which says where it is.
  - A new item is a line in the list and a drawing under the same id. A test fails if
    either is missing. An id is never renamed, because players keep what they wear.
  - A player with nothing on is the plain character. An item the list doesn't have, or a
    color that isn't `#` and six hex digits, is left off the picture.

- A player that moves. `jamma.figure(player)` is the same character with a body that moves.
  The game puts `figure.element` on its page, sizes it, and asks for a move by name:
  `figure.play('walk')`, `await figure.play('jump')`. `jamma.moves` lists them.
  - `jamma/avatar/pose.ts` is what a pose is: a few numbers, such as how far a shoulder is
    turned or a knee is lifted, and where that puts each part of the body. For a limb, more
    is further out from the middle on either side, so the same numbers left and right make a
    symmetrical pose.
  - `jamma/avatar/moves.ts` is the moves: each is a pose for every moment of it. A
    one-sided move is drawn with the throwing hand on the right of the picture, and turned
    round for a figure whose throwing hand is on the left of it. `hand` is the player's own
    left or right, so a right-hander who faces you has the ball on the left of the picture
    and the glove on the right, and seen from behind it is the other way round. What a
    player holds of their own stays where their picture has it.
  - `jamma/avatar/motion.ts` plays them. It eases into a move from whatever the figure was
    doing, and keeps `play`'s promise when the move ends or another takes its place. It is
    told the time, so its tests need no clock. `jamma/figure.ts` is the part on the page.
  - A hand can be sent to a spot of its own, and the arm works out its shoulder and elbow.
    That is how both hands stay on a bat the whole way round a swing.
  - What a game puts in a hand with `figure.hold(thing)` is an SVG element, or the text of
    one, drawn upright with the grip at `0,0`. In a move that uses both hands, the other
    hand takes hold of it too, 13 below the first. The player's own sword or wand stays
    upright whatever the arm does.
  - `figure.wear(outfit)` takes what an avatar does, a slot to an item and a color, and puts
    it on over the player's own, for this figure only. `null` takes it off again. A top can
    come with a `number`, which a jersey shows in place of the player's own.
  - The head follows the body a moment late and long hair swings, on top of whatever the
    move says, and the eyes blink. None of that happens on a device set to reduce motion,
    where a move is the one pose that tells what it is, held for as long as the move lasts.
  - A batter stands one of eight ways (`jamma.stances`) and a pitcher winds up one of five
    (`jamma.windups`), each with any arm slot. A stance is where the hands and the bat are,
    how the body stands and how it fidgets, in `STOOD`. A wind-up is the poses it passes
    through and where it ends balanced, in `WOUND`, and the pitch starts from there. A
    figure keeps the stance, wind-up, slot and hand it was last given.
  - A body and a head each turn, by a number in the pose: `yaw` and `look`, 0 for facing out
    of the picture and 1 for side on. A turned body is narrower, its shoulders and hips come
    together, its arms hang straight, and its near arm and leg are in front of its far ones.
    A turned head carries everything on the face round with it: each thing says where on
    the face it is, narrows as it nears the edge, and is gone past it, while hair and an ear
    come into view behind. That is how a pitcher turns side on and a batter swings through.
  - `figure.facing('left')` or `'right'` turns the whole figure to the side for every move.
    A walk and a run have a way of their own of going sideways, in `side`: the legs swing
    past each other. A run is not a fast walk. The foot is down for a quarter of the time,
    the heel comes up behind, the knee drives through, and the body is off the ground
    between one foot and the next, lowest over the foot that is down. `round` takes a leg
    through those without ever stopping on the way, as an eased move would.
  - A throw has a `side` too, so it goes the way the figure faces: the arm back behind the
    body, the glove pointing where the ball is to go, a step into it, and the back foot
    coming on behind. A one-sided move seen from the side is told whether the hand that
    throws is the `near` one. Facing the right of the picture a right-hander's is, and
    facing the left it is the far one, which comes out from behind the body. The hand goes
    down past the hip on its way back and over the top on its way through, so the elbow
    never cuts across the shoulder.
  - A fielder's throw is shorter than a pitch: it doesn't finish bent over the front leg.
  - A dive leaves the ground. The body goes the way of the dive, feet trailing, and comes
    down most of its own length from where it stood. `get-up` is the way back: it starts on
    hands and knees over where the figure stands, so easing into it from lying down is
    getting up, whichever way the figure was lying.
  - A figure's back is a different picture from its front, so one that turns from its back
    to its side, or the other way, is turned at once and never shows its front on the way.
  - `dance` is a happy dance that keeps going: the hips from side to side, an arm right up
    on the side they go to, and a dip on every beat.
  - A catcher's gear is three items like any others, hidden until a grown-up shows them:
    `head.catchers-mask`, a cap on backwards under a cage that goes round with the face,
    `top.chest-protector`, which from behind is its straps over the wearer's number, and
    `feet.shin-guards`, which go on over the trousers. A game can put them on a figure
    whether or not the player has them.
  - Most stances are side on to the pitcher, so from behind the plate the batter is seen
    from the side. The open one is turned to face the pitcher, so from behind it shows its
    back. A stance's turn is the `yaw` in its `body`.
  - From the front, no stance lets the bat cross the head, which would hide it: it is held
    out to the side. A test checks every stance at every moment.
  - An elbow points down and out from the body. On a body turned side on, out is toward or
    away from whoever is looking, so there it points down and a little back, and a folded
    arm doesn't stick out in front.
  - A crouch seen side on brings the knees forward with the shins under them. A shin leans
    back 9 degrees at most, or the foot would be up on its toes: a deeper crouch than that
    sits back, with the hips behind the feet.
  - From behind, a swing takes the bat round the far side of the body, over the top of the
    hands, where from the front it comes round underneath them.
  - From behind the plate the bat is this side of the head, so a stance, a swing and a bunt
    are drawn another way there (`behind` on the move): the hands by the back shoulder and
    the bat laid back over it, more in some stances than in others. Seen from behind a body turned side on, what the near hand
    holds is drawn whole and over the head, where the body would otherwise hide it.
  - `figure.facing('away')` turns a figure's back. It has no face then, hair covers the back
    of its head, and an item with a `rear` is drawn that way: a cap shows its strap, a shirt
    loses its buttons. What the hands do in front of the chest is hidden behind the body.
  - A figure shows a feeling on its face: `glad`, `sad`, `ouch`, `set` or `wow`, drawn in
    `jamma/avatar/moods.ts`. A move can bring one for part of its length, and a game sets
    one with `figure.mood`. It fades in over the player's own face and never replaces it.
  - How big a player is, is two numbers on their body, `tall` and `wide`, in percent. The
    body under the head is drawn that much taller, and its trunk and limbs that much wider
    for its height, with the shoulders and hips as much further apart. The head stays the
    size it is, so every hat and face still fits, and so does what a hand holds. A limb
    is made thicker across and no longer, so its joints stay where they are, and a spot a
    hand reaches for is as much further from the middle as the shoulders are.
    `body.small` and `body.medium`, the first way to be smaller, are still drawn at four
    fifths and nine tenths for whoever wears one.
  - A figure is the player's real size on the canvas every figure has, so a grown-up stands
    over a child and their head can be above the top of the element. A still picture
    always fits: one too tall for it is drawn smaller, all of it, from the ground up. A
    close-up for a rack shows the body every item was drawn on.
  - A body bends over at the waist, by `bow` in the pose: the trunk is drawn shorter and the
    shoulders, head and hands come down. A fielder waits bent over, a scoop gets the glove
    to the grass, and a pitch ends bent right over the front leg.
  - A figure has a bat and a ball of its own, `figure.hold('bat')`, drawn in
    `jamma/avatar/things.ts`, so every game's bat is the same bat. `figure.glove(true)` puts
    a glove on the hand that doesn't throw, in leather or a color. Catching is with the
    glove hand: `catch` for a throw, `catch-high` for a fly ball, `scoop` for a grounder.
  - A ball in the hand goes into the glove when the hands come together. The glove is then
    drawn in front of both arms, and of the hand and the ball, which are in it: a pitcher
    hides the ball until it is thrown. The hand is in the glove when the two are within 24
    of each other on the canvas, and out of it, and in front again, when they part. What
    is in front of what is `order` in `jamma/avatar/layers.ts`.
  - A glove has one of three webs, `jamma.gloves`: the plain closed `web`, an `h-web` and a
    `cross`, set with `figure.glove({ web, color })`. It is drawn with the arm coming down
    into it, so its fingers are on past the hand.
  - A `high-five` puts a hand up on the side `how.to` says, with a little hop into it, and
    has the moment `clap` for when the hands would meet.
  - A `reach` is a throw taken at a base at full stretch: a long step toward it with the
    glove right out and the other foot left behind, then up with the ball at the chest. It
    takes `how.to` too. To the glove's own side the glove goes straight out, and to the
    other the body turns to face the throw, because an arm can't get across a chest.
  - A knee that comes up in front of the body doesn't come up through a skirt. The thigh
    stays under it, where it was, and the shin is what shows in front: a pitcher's wind-up
    in a skirt had the whole leg drawn over it.
  - A skirt goes with the legs. One drawn stiff on the hips was left behind in a slide or
    a high kick, with the legs sticking out of it. A skirt, and the skirt of a dress or a
    robe, is now leant from the waistband so its middle is over the middle of the knees,
    comes up with them in a crouch, and is a little wider when they are apart
    (`skirted` in `jamma/avatar/pose.ts`). A dress and a robe are drawn in two for it: the
    top on the torso, and the skirt on the hips under it.
  - A scoop and a dive take `how.to`, `left` or `right`, for the side of the picture the ball
    is to. To the glove's own side it is an open reach. To the other it is a backhand, the
    body turned right round. `across` works out which before a left-hander's move is turned.
  - Knees bent toward whoever is looking are thighs drawn shorter. Knees bent side on come
    forward, with the shins back under them, and the body comes down as far. A slide has two
    ways of being seen: `at` is straight toward or away, down on the seat with the legs out
    in front, and `side` is across the picture, as a walk's is.
  - A figure facing left or right does a move drawn for the front as it looks from the side,
    in `sideOn`: hands that were in front of the body are in front of it still, and an arm
    lifted out to the side it has turned its back on is lifted forward. A body bent over
    leans the way it faces.
  - A move has moments a game can hang something on, in `marks`: `release` in a pitch,
    `contact` in a swing, `step` in a walk, `caught`, `land`. A game names what to do with
    `how.when`. A moment comes by the clock, not by what is drawn, so it is the same on a
    device that reduces motion.
  - An arm that reaches for a spot stays bent the way it was until the other way is clearly
    better, and then the elbow swings across. A test plays every move as a figure does and
    fails if an elbow jumps.
  - A figure draws itself only while something is changing. A game that is finished with
    one calls `figure.stop()`.
  - A new move is an entry in `MOVES`. A test checks that every move is a whole pose at
    every moment, that nothing in it jumps, and that one that loops ends where it began.

- Awards. `run.award(item)` gives the player an item for their avatar. It is recorded as
  an `award` event in the run, so it has to come before `finish`. `jamma` shows one "You
  unlocked" card over the game, with the player wearing what they won, so a game draws
  nothing of its own.
  - The card shows the first time this device sees that player get that item. An award
    made again is recorded and shows nothing.
  - A free item, and one the list doesn't have, are recorded and get no card.
  - With nobody picked, the award waits in the held run and no card shows.
  - The device keeps a copy of what each player has. The first time it is given a player's
    whole list it is told quietly, since all of it would look new.

- Points. `jamma` pays them itself, the same in every game, each as a `points` event in
  the run: 2 for a right answer on the first try, 1 on a later try, and 5 for a win. A game
  adds a bonus of 1 to 100 with `run.points(points, for)`, before `finish`.
  - A win pays for the first three of a player's day in each game, by this device's own
    count, so a quick game can't be played just for points. Right answers always pay.
  - A fast right answer on the first try pays more: the seconds that were left, divided
    by 10 and rounded. A game says how long the player had with `seconds` on `run.ask`, and
    without it there is no bonus. It is a `points` event of its own, for "Fast answer".
  - Those five numbers are what playing pays until a grown-up changes one. They are in
    `jamma/points.ts`, as `PAY`, and the page for grown-ups is drawn from the same list.
    `jamma` learns what is in force when a page opens, from the device's copy and then from
    conduit. One set to 0 pays nothing and records no event.
  - A won run's finish is written a moment after the game asks, once that count has been
    read. Every other finish is written at once.
  - With nobody picked, the points wait in the held run for whoever it is given to.

- Settings. A game says what a grown-up can adjust in its `arcade.json`, as `settings`:
  each a `key`, a `name`, a `default`, and either `choices` or a `min` and a `max`. With
  `"several": true` beside the choices it is any number of them, and comes as a list.
  `await jamma.settings()` gives every one of them by key, as a grown-up set them for
  whoever is playing: the player's own value, then everyone's, then the default. It answers
  from the device's copy when conduit takes more than two seconds, and a value that no
  longer fits comes back as the default.
  - What an item costs until a grown-up changes it is its `cost` in
    `jamma/avatar/items.json`, and whether it is hidden is its `hidden` there. Both lists
    are the only places a default lives.

- Math facts. `const math = await jamma.math()` gives the facts whoever is playing
  practices, as a grown-up set them under Learning: their own, then everyone's, then the
  arcade's. `math.skills` lists the skills that are on, and `math.ask(skill)` makes one
  question at once, in the shape `run.ask` takes, with wrong answers that are the mistakes
  kids really make. A game's level changes how fast it is, never which facts are asked.
  - Every question comes with the words to say, as `say`, and `math.say(asked)` speaks
    them in the browser's own voice for a player a grown-up turned that on for. A counting
    question's `question` is dots, and its `count` is the number, for a game that draws
    its own things to count. `math.clock` is false for a player with the clock off.
  - A game can narrow a question within the player's facts and never widen it:
    `math.ask('math.add', { upTo: 10 })`, or `{ tables: [5, 10] }`. A skill that is off, or
    tables the player doesn't practice, give `null`, so a game can tell what a player is
    ready for.
  - The facts and their defaults are in `jamma/math.ts`, as `LEARNING`, and the Learning
    part of the page is drawn from that list.

`tests/public/play/test-game/` is the smallest game that does this: a "who is playing" menu
with each player drawn on it, "Start new" and "Continue", one level with one question, a save that counts the wins, and a
Stop button. The browser tests play it, and it is never in the image.

## What is where

| Path                   | What it is                                                                       |
| ---------------------- | -------------------------------------------------------------------------------- |
| `lobby/`               | The lobby: React, with TanStack Router for its pages. `index.html` loads it      |
| `jamma/`               | `jamma`: plain TypeScript with no framework, built as one ES module              |
| `jamma/avatar/`        | The character: its rig, the list of items, how each is drawn, and how it moves   |
| `tests/`               | Browser tests, run by Playwright in Chromium and WebKit against the real conduit |
| `nginx/`, `Dockerfile` | The image: nginx serving the built files                                         |
| `bin/`                 | Scripts that check the image and the pinned versions                             |

Unit tests sit beside the code they test, as `*.test.ts`.

## Run it

You need [mise](https://mise.jdx.dev/), which installs the Node named in `mise.toml`,
[pnpm](https://pnpm.io/installation), and Docker, for conduit and for the image. Any pnpm 12
will do: it switches itself to the version `package.json` names.

```sh
mise install
pnpm install
pnpm conduit                        # the real conduit and its database, in Docker
pnpm dev                            # the lobby at https://localhost:4173, rebuilt as you edit
```

`pnpm conduit` runs `ghcr.io/regal-beagle-dev/conduit` from `tests/compose.yaml`, with a
database that lives in memory and is empty every time. `pnpm conduit:stop` takes it down.
The dev server passes `/api/` on to it, so the lobby and the API share one origin, as they do
in the arcade. conduit refuses a write from any other origin, so that port can't be changed
in one place only.

It is served over https, as the arcade is, because conduit marks its cookies `Secure`. The
certificate is made on your machine and no browser trusts it, so the first visit shows a
warning to click through.

`pnpm dev` doesn't serve `/jamma.js`. To see everything as the image serves it:

```sh
pnpm build                          # the lobby, then jamma, into dist/
pnpm preview                        # serves dist/ at https://localhost:4173
```

Never point any of this at the arcade itself. Everything conduit receives is kept forever.

## Check it

```sh
pnpm lint                           # Biome: lint and format. `pnpm format` fixes what it can
pnpm typecheck
pnpm test                           # unit tests, with Vitest
pnpm exec playwright install chromium webkit   # once, and again after Playwright changes version
pnpm test:browser                   # builds, then runs the browser tests
```

The browser tests need Docker. They start conduit themselves and stop it afterwards, or use
the one `pnpm conduit` started. They also build two things only they use, test hooks and a
stand-in game, which `pnpm build` leaves out, so neither is in the image.

That conduit has one grown-up, `grown-up`, whose password is in `tests/compose.yaml`. The
tests sign in to its admin page as them, to read a run there the way the arcade's grown-ups
will. With `pnpm conduit` and `pnpm preview` running, so can you, at
`https://localhost:4173/admin/`.

The tests run over https with that same untrusted certificate, which they are told to
accept. Every test runs in both browsers, here and in CI. Over plain http, WebKit on Linux
throws away conduit's `Secure` cookie, and CI used to skip most of the WebKit tests.

CI runs the same commands on every pull request, then builds the image and checks it.

## The container

One image of plain files, served by nginx on port 8080 as user 101. Nothing in it runs Node.

```sh
docker build -t lobby:dev .
bin/smoke-image lobby:dev           # runs the image and checks what the arcade counts on
```

- `/` is the lobby and `/jamma.js` is jamma.
- `/avatar/items.json` is the list of items an avatar can wear, for whatever else needs it.
- `/arcade.svg` is the arcade's emblem, from `public/`. It is the picture on the lobby's
  tab, and the lab's home page shows the same file on the arcade's tile.
- `/games.json` is not in the image. The arcade keeps that list, and mounts it into the
  container as `/srv/arcade/games.json`. It looks like `{"games": ["tic-tac-toe"]}`: each
  name a game's folder under `/play/`, in the order they go on the shelf. Without it the
  lobby still comes up, with an empty shelf.
- Everything is served with `Cache-Control: no-cache`, so a new `jamma` reaches every game
  as soon as it ships. Only the lobby's own files under `/assets/`, which have a hash in
  their names, are kept by the browser.
- `/unsent`, `/players`, `/players/<player>` and `/grown-ups` are the lobby too: every page
  the lobby has is listed in `nginx/default.conf`, as well as in `lobby/router.tsx`, so that
  opening or reloading it finds the lobby.
- The lobby's own files are linked from the top of the address, as `/assets/…`, so a page
  one level down still finds them. It is always served from the top.
- A file that isn't there is a 404, and so is a page the lobby doesn't have.
- It runs with a read-only filesystem, as long as `/tmp` can be written to.
- It needs no settings and reads nothing from the environment.

Merging to `main` is the release. The version is one line in `VERSION`, such as `v1.7.0`,
and a pull request that should ship raises it. When `main` gets a version that has no tag
yet, the `release` workflow runs every check, publishes
`ghcr.io/regal-beagle-dev/lobby:v1.7.0` for amd64 and arm64, and tags the commit it built.
A merge that leaves `VERSION` alone publishes nothing.

## Versions

Every version is pinned: packages in `pnpm-lock.yaml`, images in the `Dockerfile`, and
actions in `.github/workflows/` by commit. Dependabot proposes new ones each week, and
merging its pull request is the upgrade.

pnpm's own version is the `packageManager` line in `package.json`. CI and the image's build
both read it from there, and `pnpm-lock.yaml` records it too.

Node's version is written twice, in `mise.toml` and in the `Dockerfile`, and Dependabot can
only change the second. `bin/check-node-version` fails in CI until the two match, so a pull
request that moves Node needs the same version put in `mise.toml`.
