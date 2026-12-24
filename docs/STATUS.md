# Status

Updated 24 December 2026.

## Where the build stands

**The app opens on a bike and a row of real wheels to try on it.** One line at the top says what it is
for: "See new wheels on your bike before you buy." The bike is a real one, as its maker pictures it, on the
wheels it is sold with to the left of a line and on new ones to the right. Tap or swipe to another wheel
and it goes on the bike, on tyres that suit it, with its name, its maker's depth and weight, and one line on
what it means beside the wheels the bike came on. "Before" puts those back everywhere: on the bike, in the
middle of the row, and in the name and the numbers. Six bikes can be picked, and one button puts a photo of
the rider's own there, which the next visit opens on. From there: what to check before buying, and a
picture and a message for a shop or a friend.

Each wheel is its maker's own picture: rim, lettering, spokes and hub, at its published depth,
behind the fork, the stays and the chain, in the photo's own light, and on a tyre it takes. It works
on photos taken from the side and on photos taken from an angle. The photo is measured by its own
wheels, so all of it is to scale, and it never leaves the rider's device.

How it came to this, over 22 and 23 December 2026:

- The founder found a 3D showroom of generic bikes short of the real thing, makers' studio photos
  with parts swapped in too static, and a 3D bike made from one maker photo wrong on its far side.
- The founder then asked whether this was worth building when anyone can mock up a bike with an
  AI image tool. The answer given, and agreed: the parts worth building are the measured ones,
  on the rider's own photo. See "The 3D trial, and the question it raised".
- The first photo screen took that too narrowly. A named wheel changed only how deep the rider's
  own rims were drawn. The founder, 23 December: "it actually does not switch to those wheels.
  It's only like putting it deeper or thinner. Which mitigates the whole point of doing this.
  Which is understanding what different wheel brands and models will look like on the user's
  bike." And of the photo tips, the frame size and the tyre: "nothing happens. So I don't get
  what the point of this is."
- So a wheel is now offered only if there is a picture of it to put on, and every control on a
  main tab changes the picture. What only feeds the measuring sits behind the Measure tab, which
  says what it is for.
- The same day the founder cleared more makers and raised two things. Gravel wheels will not take
  road tyres, and may not go in a road frame, "but that's OK because that's up to the owner's
  discretion. How do we solve for this and provide a good experience". And, with two photos of a
  bike leaning on a tree, taken from three-quarters: "how can we make sure the wheels could be
  thrown onto here as well?" See "Tyres" and "Photos taken from an angle" under Built.
- Later that day the founder changed the direction. The rule: "Every screen must leave me able to do
  something I couldn't do before it: read something, respond differently, or decide something. If a
  screen only welcomes, explains, tests, encourages or reports progress, cut it." For this app: open
  on a bike and a question to spend money on, compare two real options in the same spot, choose by
  eye before seeing the numbers, always finish against what is owned already, then let riders ask
  about their own photo. The renderer and the measuring stay as they are. So the five tabs are no
  longer the first screen: they are the bench, behind it.
- The first screen made from that put two unnamed wheels on a bike and asked "How deep is too deep?".
  The founder turned it down when they saw it: "No I don't like this concept, I have no idea what this is
  for and took a long time to figure it out. Even when i had context about what this is, it took me a
  long time, imagine someone without context and never seen your sites before." So the questions are gone,
  and the first screen is the plain one described above, which the founder agreed to in outline. Of the
  first sketch of it they said: "Build it but it's not good looking enough of a site design".
- They tried that one in its private preview the same night, and it did not win them over: "it's kind of
  unconvincing in terms of the value that I'm trying to get here". New wheels went on whatever tyres the
  bike had, "which doesn't always make sense because a road wheel wouldn't be able to do a mountain bike
  tire". Choosing the S-Works Crux 5 only gave the photo another name: "it's still the same bike that was
  shown before". The wheels in the row could be dragged up and down, "which causes the wheels to bob up and
  down". And "there's no way to snap back to my original wheel set": "I can go to before, but it doesn't do
  anything with the actual wheel information and the actual wheels visuals". All of it was so. What is
  here now is the answer: see "The try-on screen" and "Tyres" under Built. They have not said yet what
  they make of it.

### Built

1. **The try-on screen** (`apps/web/src/room`: the first screen).
   - **Six bikes to pick from**, each as its maker pictures it, on the wheels and tyres that build is sold
     with: Cervélo S5, Canyon Aeroad CFR, Canyon Grail CFR, Specialized S-Works Tarmac SL9 and SL8 and
     S-Works Crux 5. Picking one shows that bike, on its own wheels. It opens on the S5. Three riders'
     photos are in the same list, and the rider's own first of all. Only a photo of the rider's own can be
     told which bike it is ("Which bike is in your photo?").
   - The wheel in the middle of the row is the one on the bike. The row holds the wheels for the
     riding the bike is for, shallow to deep, with makers taking turns where their rims are about as
     deep. "All wheels" has every one of them by maker, road and gravel, and those already tried. The row
     rolls sideways and moves no other way.
   - **The wheels the bike came on stand in the row too**, in their own picture (cut out of the photo:
     `cutout.ts`), marked "On it now". "Before" brings them to the middle, with their name and numbers, and
     "After" the ones that were being tried. Dragging the line all the way does the same.
   - One line under the numbers says the thing most worth knowing: a conflict between published numbers
     where there is one ("On 44 mm tyres. Cervélo lists 34 mm at most."), or how the wheel differs from
     the ones on the bike now ("154 g lighter, 2 mm shallower than the Reserve."). It opens "Before you
     buy": both pairs side by side, what to check, and the pages the numbers were read on.
   - The makers' pictures are cut out on white, so only the bike is seen: it stands in the room's own light,
     with a shadow under its tyres that goes up and down with them.
   - A rider's own photo is measured on their device, with rings filling round its tyres meanwhile. The
     main button uses that time to ask which wheels are on it and which bike it is, since both make the
     comparison exact. Neither has to be said. Another wheel can be picked while it is measured. What
     traces the photo is fetched as soon as the rider reaches for one.
   - "Save or send" makes one picture of the bike on the new wheels, with their numbers and the way it
     was before, and a message with the numbers and their pages. The app sends nothing itself: the
     picture goes to the phone's own way of saving or sending (`hand.ts`), and the message is there to
     copy.
   - The next visit opens on the rider's own bike, on the last wheels they tried (`memory.ts`). The bikes,
     up to four of their photos and the wheels tried are kept in that one browser, and one button
     forgets them all. A photo is kept as soon as it is opened: one that was not measured before the
     rider left is offered again, and one the browser has dropped is asked for again.
   - The photo is as large as the screen allows (`arrange.ts`). Where a rider's photo is too narrow for
     the screen, what is round it is the same photo out of focus. From 900 pixels wide the words stand
     beside the bike and not under it, and on a phone turned on its side the row does as well.
   - On a phone the edge of the screen cuts through a wheel, which says that there are more. Anything
     wider has an arrow at either end of the row, and five whole wheels or more between them.
2. **The bench** (`apps/web/src/TryOn.tsx`): the five tabs that were the first screen until
   23 December. It is behind the bike's name at the top, under "Other tyres and depths".
   - Wheels: every wheel there is a picture of, as picture cards, all together or by road, gravel
     or maker. Picking one puts it on both wheels. Its depth, widths and weight are given beside
     the rider's own depth, with a link to where they were read. Over 65 mm is flagged against the
     UCI's road-race limit.
   - Tyres: how wide, black or tan walls, slick or knobbly, each drawn on the photo.
   - Depth: the rider's own rims, redrawn from 20 to 90 mm as a ruler is dragged, with the three
     real wheels nearest that depth a tap away.
   - Photo: take or choose one, or open a sample. A build opens on a sample: a rider's own photo
     where the build carries one (only the private preview does), the drawn bike where not.
   - Measure: the photo as taken, with the rings the ruler found, what they read and which ruler
     gave the scale. The bike, its size and its tyre can be named here, which steadies the scale
     and brings the widest tyre the frame's maker lists. A rider whose bike is not in the
     catalogue can give that width. Where two wheels cannot be made out, the rider taps each one.
   - Compare: press and hold the photo, or the button over it, to see it as taken.
3. **The ruler for real photos** (`packages/core`: `locate`, `field`, `trace`, `read`, `measure`,
   `shape`). A wheel is read as an ellipse at any slant, and each ring keeps its own centre.
   - Every edge votes for where a circle's centre would be: that finds the wheels.
   - Every ring of a wheel is the same ellipse at a different size, so one rule says which way
     all their edges face. Fitting it gives the wheel's centre and shape without knowing which
     ring is which.
   - Each ring is then followed round on its own. The outermost is the tyre; the innermost that
     darkens going outward is the rim's inner edge; fainter rings between may be the line where
     tyre meets rim, and which one is settled with the bike's other wheel.
   - Millimetres come from that line where both wheels show it and agree (317 mm from the hub on
     a 700c wheel), else from one wheel's, else from the tyre's size if given, else from a typical
     tyre. A named bike's chart wheelbase checks the choice and, if nothing agrees, sets the scale.
4. **Tracing the bike in front of its wheels** (`packages/core`: `segment`, `front`, `outline`,
   `study`; run by `apps/web/src/tryon/bike.worker.ts`). A small open segmentation model
   (MobileSAM, 19 MB, in `apps/web/public/models`) runs on the rider's device and answers "what
   thing is at this point?".
   - It is pointed by geometry: every bike has its bottom bracket about 400 mm ahead of the rear
     hub and its fork leaning back from the front one, and the ruler says how big and where.
   - No answer is believed until it looks like the part: a fork blade is a straight thing of
     steady width from hub to crown. Straight parts are then redrawn from their own two edges.
   - It finds the fork, the seat stay and chainstay, the chainring and crank, the cassette, the
     derailleur and both runs of chain (which are too thin for the model and are looked for as
     straight lines off the chainring), and which way the bike faces.
   - It also sharpens the wheels' outlines: it sees rim and tyre as one dark ring whatever is
     behind them, and the photo's own edges beside that ring then give the numbers.
   - `gaps.ts` finds anything else in front of a wheel: a flower, grass, a post, a bottle. Rim and
     tyre are one ring, so wherever the ring is broken something stands in front of it, and the
     model is asked what. A bike cut out by its maker has nothing there but its own parts, so this
     step is left out for those.
   - `print.ts` tells what is printed on the old rim from what stands in front of it. A coloured
     badge breaks the ring as a petal does, but a word is long and low, and where there is one petal
     there are more. So badges and lettering go with the old wheel.
   - `beside.ts` traces the frame, bars and crank past each tyre's edge, so that a wider tyre goes
     behind them.
   - The model draws nothing and moves nothing. It only says which pixels are what.
5. **Photos taken from an angle** (`packages/core/src/angled.ts`). From three-quarters a wheel is
   a narrow ellipse, the nearer one is drawn much bigger than the other, the front one is often
   turned, and either can run out of the picture. The first reader has nothing to hold on to there,
   so a second takes over, with nothing for the rider to do. It looks for wheels in copies of the
   photo squeezed every way a wheel could be, and believes only what the model sees as a ring.
   - Each wheel then has its own centre, slant and scale, so the maker's wheel goes in at the right
     size on each.
   - Two things cannot be had from an angle and the app says so: the distance between the hubs, and
     tyres narrower than the rider's own (their tread shows beside their wall, and a narrower tyre
     would leave it standing).
6. **The wheel swap** (`packages/core/src/swap.ts`). The rider's rim, spokes, valve and lettering
   come out; the maker's picture goes in, in the same slanted ellipse, its outer edge where the
   rider's tyre meets the rim and its inner edge at the published depth. The studio's blacks and
   whites are carried to what black and white came out as on the old rim, and the old rim's light
   is laid on the new one. Whatever stands in front, and everything outside the rim, stays as
   photographed.
   - `spokes.ts` finds the old spokes from the holes in the old rim. A rim is drilled evenly, so the
     holes are counted first, and each spoke is looked for from its own hole towards the hub. The
     valve is looked for between two holes. Where no even drilling can be read, as on a wheel laced in
     threes, each spoke has to show for itself.
   - What was behind a spoke is drawn in from its two sides. Where they go together they are joined, so
     the edge of a door, the seam between two boards or the rib of a leaf runs on. Where they do not, as
     in grass, each side is folded over it.
7. **Tyres** (`packages/core/src/tyre.ts` draws them; `apps/web/src/tryon/tyres.ts` decides which).
   The photo's own tyre is unrolled, what hides it filled in from either side, and drawn back as
   high as the new width stands, behind the frame. What a lower tyre leaves bare is drawn in from
   the ground or wall past it. Knobs and tan walls are this app's own drawing, and no maker's.
   - **A wheel brings a tyre that suits it.** A road wheel goes on with road tyres and a gravel wheel with
     gravel tyres, whatever the bike had on: as wide as the wheel's maker suggests, or else 30 mm for road
     and 40 mm for gravel, within what the maker lists. A wheel for the riding the bike's own tyres are for
     goes on those, or on the nearest size its maker gives where they are outside it. So Zipp's 454 NSW
     goes on a Crux 5 with 28 mm road tyres in place of its 45 mm gravel ones, and ENVE's G SES 6.7 Pro on
     an S5 with 44 mm gravel tyres. The kind and the width are among the wheel's numbers on the screen
     ("road tyres, 28 mm"), and the card says so before it is picked.
   - On a maker's own picture, what is behind the bike is one flat colour (`ground.ts`), so a lower tyre
     leaves exactly that behind it, and a wider one goes behind the frame to the pixel.
   - A widest that the maker only suggests is mentioned and changes nothing.
   - **The call is the rider's.** Nothing is refused or hidden. The Tyres tab draws the tyre
     end-on between two lines as far apart as the frame maker's widest, and gives both makers'
     numbers: "Cervélo lists 34 mm as the S5's widest: 10 mm less. Whether to run it is your
     call." A photo from the side cannot show that, so the drawing does. Any width can be put on
     any wheel by hand, the rider's own included.
   - **Walls are told by their colour**, not by how bright they are: low sun makes black walls pale.
     Only the walls that would change the picture are offered, or both where the two tyres differ.
8. **The rim change** (`packages/core/src/rim.ts`), behind the Depth tab. The band between the
   rim's inner edge and the line where tyre meets rim is unrolled once and redrawn at any depth.
   It now keeps what stands in front of the wheel still, by the same tracing.
9. **44 real wheels.** `tools/photos` fetches each maker's own side-on picture, lifts the wheel
   off its backdrop and measures its rim: Zipp (11), ENVE (10), Scope (5), Roval (5), Cadex (4),
   Bontrager (4), Reserve (3) and Campagnolo (2). Thirteen are gravel wheels and four more are sold
   for road and gravel both. Scope photographs its wheels with a brake disc on; it is taken out from
   behind the spokes, since the rider's own disc stays. The pictures are the makers' and are not in
   the repository.
10. **The first ruler, in TypeScript** (`packages/core`: `find`, `rings`, `ruler`, `morph`). The
    prototype's measuring, wheel finder and rim-depth morph, ported with no page code. It gives
    the prototype's answers to the last bit on every function. This was the brief's M0. It reads
    generated photos and is no longer what the app uses.
11. **The skeleton** (`packages/core/src/skeleton.ts`). A geometry chart in, the frame's points
    out: axles, bottom bracket, head tube, seat tube, and where spacers and a stem put the bar. It
    takes a chart's head tube length or its fork length, whichever the chart prints.
12. **The catalogue** (`packages/catalogue`). Real bikes and parts as numbers, each with the page
    it was read on, the day, whose number it is, and how it was read.
    - Six bikes, every size: Cervélo S5, Canyon Aeroad CFR, Specialized S-Works Tarmac SL9 and
      SL8, Specialized S-Works Crux 5, Canyon Grail CFR. Each has the widest tyre its maker lists,
      read from the maker's own page.
    - 44 wheelsets from the eight makers above, read from the makers' own pages on 23 December but
      for a few widths and spoke counts. 41 have a narrowest or a widest tyre, as a limit or as advice: Bontrager gives
      none for three.
    - Four groupsets: Shimano Dura-Ace R9200, Campagnolo Super Record 13, SRAM Red AXS, SRAM Red
      XPLR AXS, with every chainring pairing and cassette read.
13. **The 3D showroom** (`apps/web/src/Showroom.tsx`, reached from the bench's Photo tab). One bike in 3D on a dark polished floor or in a white studio,
    with a tray of seven tabs:

- Bike: the sample frame or a real bike, and its size. A real bike is drawn as one of three
  generic frames of this app's own (aero road, all-round road, gravel) on the maker's
  published geometry. Stack, reach and wheelbase are read back, the drawing's wheelbase beside
  the chart's.
- Wheels: a named wheelset, with its maker's depths, widths, spoke counts and weight, and its
  name set on the rim in the app's own lettering; or a plain rim of any depth from 20 to 90
  mm, front and rear together or apart. Tyre width; black or tan sidewalls. A tyre narrower or
  wider than the rim's maker lists, or wider than the frame's maker gives room for, is flagged
  as a conflict between published numbers. A rim over 65 mm is flagged against the UCI's
  road-race limit, on road frames and road wheels.
- Gears: a named groupset with its chainrings and cassettes, one ring or two, a front
  derailleur where there are two; or a plain two-ring set.
- Cockpit: spacers, stem length, stem angle, bar width, and a stem and bar or a one-piece bar.
  The bar's move is read back in millimetres, labelled a preview and not a bike fit.
- Saddle: height, how much post shows, cover colour.
- Extras: one or two bottle cages, 500 or 750 ml bottles. In the side view a clash with the
  top tube or the other bottle is flagged.
- Colour: six frame finishes, six bar tapes, and the room: showroom or white studio.
- Views: side, three-quarter, front and rear, the last two all but head on; the camera goes to
  the part being changed.
- Sources: a sheet listing every published number on the bike shown, the page it was read on
  and the day.

14. **The makers' photo view**, inside the 3D showroom. A maker's own studio photo of a bike with another maker's wheels put in
    at true scale: the rims and spokes are lifted out of the bike photo, the new wheels' photos
    go in behind, and the bike's own frame, tyres, chain, cassette and rotors stay in front.

- Bikes: Cervélo S5, Canyon Aeroad CFR, Canyon Grail CFR. Wheels: ENVE SES 4.5 Pro, SES 6.7
  Pro and G SES 6.7 Pro, Scope Artech 4 and 6, Zipp 303 XPLR SW.
- `tools/photos` fetches and cuts the photos. The makers' photos are not in the repository
  and are not deployed: a build without them has no photo view.
- Each bike photo is measured by its own wheels. Its scale is set from the maker's wheelbase
  chart, and a wheel is drawn so its rim is as deep as its maker publishes.

15. **Checks.** Format, lint and types; unit checks; the wheel finder on generated photos; the
    catalogue's data check; the app driven in Chrome at phone and desktop sizes, served with its
    live headers. GitHub runs them on every push to `main` and on every pull request
    (`.github/workflows/checks.yml`).

### Not built

- **A named tyre on a photo.** Width, walls and tread change; a maker's own tyre, with its own
  tread and lettering, does not go on.
- Every other part on a photo: handlebars, saddles, groupsets, cages, pedals.
- A different wheel front and rear.
- **Prices.** The app gives none and says to ask the shop.
- Nudging the rings by hand, and a camera guide.
- Sharing by link, or carrying what is kept to another device.
- Photoreal "Develop" renders and accounts.
- Any maker's own shapes or logos in the 3D showroom.

## What the checks measured

- **The port matches the prototype exactly.** Every function, all six test photos, pixel for
  pixel and number for number.
- **The new ruler on nine generated photos, with no taps**: the six below and three squeezed at
  a slant (20, 25 and 28 degrees off square). Tyre edge within 0.14 px, the wheel's shape within
  0.0006, the wheelbase within 0.28%, the centre within 1.1 px. Rim depth within 3.8 mm of the
  drawing's nominal 45: the sample is drawn with light lines 2 mm wide along the rim's edges, and
  the ruler reads to one side or the other of them.
- **Each step of the new ruler** on drawn rings with known answers: where the wheels are, a
  wheel's centre and shape from which way its edges face, rings told from straight lines, a ring
  off-centre read as off-centre.
- **The rim change** on a slanted wheel whose two rings do not share a centre: the photo's own
  depth changes no pixel; nothing outside the line where tyre meets rim is written at any depth;
  a deeper or shallower rim's inner edge lands where asked all the way round; something marked
  as in front is kept to the pixel and not smeared round the rim.
- **Tracing and the wheel swap** on a drawn bike whose every part is known to the pixel, facing
  either way, with a stand-in for the model that answers by colour: every part is found; over
  94% of what stands in front of each rim is kept and under 2% of what does not; a first reading
  put 9 px wrong is put right to within 1; a new rim ends where its published depth says at 30,
  48 and 80 mm; what is in front, and everything outside the rim, is the photo's own to the
  pixel; the old spokes and lettering are gone; a black rim takes the photo's black and a red one
  stays red. The edge of a drawn door behind the wheel stays straight where spokes crossed it, and
  thin seams in it stay whole for 98% of their length.
- **The spoke finder** on drawn openings with every spoke known: rims of 16, 18, 20, 21, 24 and 28
  holes, a hub seen to one side as from an angle, and a valve that is not midway between two spokes.
  A wheel laced in threes is not given a count, and most of its spokes are found the other way.
- **Every maker's wheel put on a rider's photo and taken out again** (a script, not one of the
  checks), so that what was behind it is known. On two photos from the side, half the wheels leave no
  more than 2% and 6% of their spokes behind; on one from an angle, over leaves, no more than 16%.
- **A bike drawn from three-quarters**, 32 to 56 degrees round, one wheel nearer than the other:
  both wheels are found with no help, also with leaves over one and the other half out of the
  picture; nothing is made up where there is no bike; each wheel gets its own scale and both rims
  read within 5 mm; a leaf stays in front of the wheel and the old rim's lettering does not.
- **Tyres on the drawn bike**: one asked for at the photo's own width changes nothing; a wider or
  lower one stands at its own height; a wider one goes behind the frame, the derailleur, a petal
  and the grass; lettering on the old tyre is covered; knobs come out the size of a real knob's;
  ground drawn in behind a much lower tyre is as sharp as the ground beside it.
- **The same bike cut out on a flat colour, as a maker pictures one**: an old wheel comes off to the bare
  ground, to the pixel; a road tyre in place of a knobbly one leaves nothing of it; a wide tyre in place of
  a road one goes behind the frame with none of the ground's light left between them; and one of its own
  wheels by itself is whole, with the fork gone from in front of it.
- **The six makers' pictures, read by the ruler**: all twelve rims within 4 mm of the depth that is
  published for them, and eight within 2.
- **Where everything goes on the screen**: on thirteen screens, from a small phone, upright or on its
  side, to a wide desktop, with photos of seven shapes, the bike is on the screen, the photo's sides are
  on whole pixels, and nothing lies over anything else.
- **Which wheels stand in the row, and what is said of them**: the right ones for road and gravel,
  shallow to deep, seldom two of one maker together; how a wheel differs is told in the makers' own
  millimetres and grams; published numbers at odds are flagged and the call is left to the rider; and
  what this device kept is read back as it was written, or left alone if it is something else.
- **The try-on screen in Chrome**, with the real model running in the page, at nine sizes from 320 by 568
  to 1280 by 800, 390 by 664 and 390 by 610 among them: it says what it is for and shows both sides of it at once; the
  screen has its shape before the photo is there and nothing moves when it comes; whichever wheel is
  tapped or swiped to goes on both of the bike's wheels, and the old ones back; nothing moves from wheel
  to wheel, whatever the length of its name; the row rolls sideways and a finger going up or down moves
  nothing; "Before" and "After" move the bike, the row, the name and the numbers together; a bike that is
  picked is the one shown, on its own wheels, whatever was said of it before; a road wheel on a gravel
  bike has road tyres, and a gravel wheel goes on a road bike with both makers' numbers;
  a wheel's picture that does not come is said, and fetched when asked again; a rider's own photo gets
  the wheel picked while it was measured, is there on the next visit, and is not lost if they leave
  before it is measured; one button forgets the lot; and it all works where the browser keeps nothing.
- **Which tyre a wheel is shown on**, for every wheel in the catalogue, every bike and any tyre:
  always inside its maker's sizes unless the rider picks otherwise, and nothing the app says ever
  claims a tyre or wheel fits.
- **The bench in Chrome** at 390 by 760, 390 by 664, 360 by 640 and 1280 by 800, with the
  real model running in the page, on the drawn sample and on drawings handed over as a rider's
  photo: picking a wheel puts its picture on both wheels, behind the fork, and changes nothing
  above them by a pixel; a gravel wheel goes on a road bike with the tyre it needs, and both
  makers' numbers are given; tyres change on their own; no wheel is offered without a picture;
  every control stays on screen; pressing the photo shows it as taken; a slanted drawing is read to
  20 degrees, 1% on wheelbase and 4 mm on rims; a drawing from three-quarters gets its wheel with
  nothing to tap; a picture with no bike asks for taps; and while a photo is measured, traced and
  given a wheel, the page fetches only this site's own files and hands over nothing.
- **The makers' wheel pictures against their published depths.** Read off the 76 pictures, every
  rim comes out deeper than published, half of them by 1.3 mm or less and the worst by 5.6: a wheel
  photographed from close looks a little deeper than it is. The app draws each at its published
  depth.
- **The first wheel finder on six generated photos** (plain wall, garage door, brick, dark wall, 2.5%
  and 6% narrow, 4.5% short), from 16 fixed and 60 random pairs of taps each, up to 12% of the
  hub distance off: all 462 fits within tolerance. Worst centre 0.72 px (limit 2), worst rim
  depth 2.03 mm (limit 2.5), worst wheelbase 0.30% (limit 1%). About 0.2 s a fit on a desktop.
- **The morph**: a morph to the current depth changes no pixel; pixels outside the wheels are
  untouched; the new inner edge lands within one pixel (worst seen 0.45).
- **The 3D showroom in Chrome** at 390 by 760, 390 by 664, 360 by 640, 844 by 390 and 1280 by 800:
  nothing scrolls, no control spills, every control changes the bike and its numbers, and the
  page asks no other site for anything.
- **The catalogue.** Every number has a source address, a read date under twelve months old and
  a unit. Each geometry chart is checked against itself: stack, reach, head angle, fork offset,
  chainstay and bottom-bracket drop fix the wheelbase, and the chart prints the wheelbase too.
  Of the 26 sizes whose maker prints a fork offset, 25 draw within 1 mm of the chart's
  wheelbase. The other, the Crux 5 in size 49, draws 2 mm short: there the chart's own numbers
  disagree, and the app shows both. Canyon's 14 sizes match by construction, because their fork
  offset is worked out from the wheelbase, so this check says nothing about them.
- **Makers' studio photos agree with published numbers** (the cutting tool's own measuring, not
  the ruler above). Read by its wheels alone, Cervélo's S5 photo gives
  a 981 mm wheelbase against the chart's 982 for size 56, and rims 63.4 and 56.5 mm deep against
  the 64 and 57 their maker publishes. Canyon's Aeroad photo gives 55.6 mm rims against 55, and
  the Grail's 50.2 against 50.
- **The frames clear their tyres.** On every frame and size, with the widest tyre on offer, the
  seat tube and the fork crown are drawn 6 mm clear of the tyre.

## Real photos: what the ruler read

Seven photos from the founder, kept out of the repository (`.cache/real-photos`, with what each
should read). `npm run ruler` reads them and draws the rings it found on a copy of each. The
brief's test for M1 is rim depth within 3 mm of the maker's figure and wheelbase within 1%, on
twelve photos. These are seven, of two bikes, shrunk by the app they were sent through to about
1,500 and 1,900 pixels wide.

As the app reads them, knowing nothing about the bike or its tyres: its first reading, then after
the closer look with the segmentation model.

| Photo                                                  | Maker's | First reading | After the closer look | Wheelbase | Chart |
| ------------------------------------------------------ | ------- | ------------- | --------------------- | --------- | ----- |
| Road bike on a pale wall, 19° off square               | 55, 49  | 54.9, 48.7    | 55.1, 50.1            | 971       | 973   |
| Road bike indoors, dark floor, front wheel turned, 31° | 55, 49  | 53.8, 47.5    | 57.4, 50.3            | 957       | 973   |
| Road bike on grass against a pole, 23°                 | 55, 49  | 54.1, 51.8    | 55.4, 50.9            | 970       | 973   |
| Gravel bike, black rims on a dark wall, 26°            | 67, 60  | 64.5, 64.5    | 63.9, 59.1            | 1016      | 1034  |
| Road bike from three-quarters among flowers, 58°       | 55, 49  | 52.1, 46.4    | 54.8, 47.5            | not read  | 973   |
| Road bike on a tree, close, both wheels cut off, 51°   | 55, 49  | 50.1, 53.7    | 56.6, 48.9            | not read  | 973   |
| Road bike on a tree, foxgloves over the rear, 50°      | 55, 49  | 51.5, 47.4    | 53.2, 51.7            | not read  | 973   |

After the closer look thirteen of the fourteen rims are within 3 mm of the maker's figure, and the
other is 3.1 mm out. The wheelbase is within 1% on two of the four photos that can give one, and
1.7 and 1.8% short on the others. Every wheel was found with no taps.

What this does and does not show:

- The first finder, checked only on generated photos, fell back to a guess on every wheel of
  these, with wheelbases up to 9% out.
- **None of these photos is square-on.** Four were taken from 19 to 31 degrees to one side, of
  bikes leaning on walls, and three from 50 to 58. The brief asked for a retake past 15 degrees;
  real photos are like these, so the ruler reads them and says how far off square each is.
- **The three from an angle read better here than they should be trusted to**, because the reading
  hangs on small things. Each was also read in eleven copies such as another phone or browser might
  hand over: scaled, cropped, compressed again, a little brighter, darker or softer. Of those 66
  rims half came within 1.5 mm of the maker's figure and nine in ten within 8, and the worst was 11
  out, so the app says to allow 10. In the app itself, in Chrome, the three read 57 and 47, 57 and
  49, and 55 and 47. A new wheel still goes in at the right size: its edge is the rider's own tyre.
- **Which line is where the tyre meets the rim is still the weak point.** On the indoor photo the
  closer look settles on a line 4 mm outside the real one, on both wheels, and reads worse for it.
- Seven photos of two bikes with one make of wheel are too few to trust thresholds set on them.

## Known limits

Found while building.

The try-on screen:

- **Only the founder has tried it, and not yet as it is now.** What changed on 24 December has been driven
  in Chrome at phone sizes, not on a real phone. Before that, two readers with no idea what it was, shown
  pictures of it, said what it is for within a couple of seconds. They were AI readers, not people.
- **A photo of the rider's own takes a while before the first wheel is on it**: in a desktop Chrome,
  about 12 to 19 seconds from the side and 30 from an angle, once the model has been fetched. The model is
  fetched while the rider is finding the photo. Naming the wheels and the bike fills some of it, the rings
  show how far it has got, and the row can be looked through; the rest is waiting. On the next visit the
  bike is there in about 3 seconds.
- **That wait could be about half as long on a site of its own**, by letting the model run on several
  threads. That takes two more headers there (`Cross-Origin-Opener-Policy` and
  `Cross-Origin-Embedder-Policy`), more than one of `numThreads` in `segmenter.ts`, and a guard on what
  the worker answers to. It cannot be had in the private preview, which is a page inside another site's.
- **No prices**, so a comparison is about looks, depth, weight and published limits, not value.
- **The six bikes are shown in one size, one build and one colour each**: the one their maker pictured.
  The Canyon Aeroad and Grail are sold on DT Swiss wheels, which can be shown as they are and not tried on
  another bike, because DT Swiss's own pictures are not in.
- **On a photo taken from an angle a road tyre cannot take a gravel tyre's place**: some of the old tread
  would show. The app says so, and shows the wheel on the tyres in the photo.
- **What is kept can be lost.** It lives in one browser. Safari clears what a site has kept after
  about a week without a visit, and a private window keeps nothing. In the private preview an iPhone
  drops it as soon as the browser is closed, because the app sits in another site's frame there. So
  the preview keeps which wheels were tried with its page as well (`tools/preview/host.js`), where only
  they can read it. Their photos are not sent there: the app asks for them again. None of this has
  been tried on a real iPhone.
- **How soon it is there.** On a processor held to a quarter of its speed and an ordinary 4G connection:
  the words in half a second, the bike itself in 1.7 and the new wheels on it in 4.5 to 5.

The bench, the ruler and the wheel swap:

- **Hard photos read a few millimetres out**: see the section above. Black rims on a dark wall,
  grass over the tyres, and a floor as dark as the tyre are the hard cases. The app says "about"
  beside a rider's own rim depth.
- **A sheen on the tyre's wall can pass for the line where tyre meets rim.** It sits a few
  millimetres outside the real line and makes the rims read deeper. Two wheels agreeing does not
  rule it out. Naming the bike does, through its wheelbase.
- **A tyre's height is known only roughly from its size.** The rule used (a tyre is as tall as
  it is wide, 4% wider than its label) fits the one road tyre checked and not the gravel bike's,
  whose tyres read about 45 mm tall against a labelled 55. The Tyres tab draws by the same rule, so
  a real tyre can stand a few millimetres taller or lower than drawn, by make and by rim.
- **From an angle** a rim's depth is read to within about 10 mm, the distance between the hubs is not
  read, and only wider tyres can be drawn. The new wheel is a flat picture laid in the wheel's slant, round
  the rider's own hub: the round of its rim does not turn with it.
- **The tyre is taken to be the outermost clear ring.** A mudguard, or a tyre's shadow on a
  wall, could be taken for it. Not seen yet, not ruled out.
- **A photo taken from very close** draws the nearer wheel much bigger (15% in the indoor
  photo). The wheelbase is put right for that only roughly.
- **700c wheels only.** A 650b wheel needs its own figure for the line where tyre meets rim.
- **Which way the bike faces is told from its chainstay**, checked on drawings facing both ways.
  No real photo of a bike's left side has been tried.
- **On the Depth tab, the rider's own lettering stretches with the rim**, as in the prototype.
- **A shallower rim shows a ring the photo never showed.** It is filled by folding what lies just
  inside the old rim outward. On a plain wall or grass this does not show; a pattern would.
- **A scrap of an old spoke or valve can be left behind** where it lay on something like it, such
  as pale grass, a drawer's edge or leaves. The spokes and valves of the wheels in the founder's own
  photos come out. Other wheels, tried on those photos, leave more: wheels laced in threes, and any
  wheel seen from an angle over leaves. A brake disc seen through the wheel is the rider's own.
- **Coloured lettering on an old rim can stay in front of the new one.** Tried on copies of the
  photos with their lettering recoloured: under 2% stays from the side, but from an angle three
  wheels of 24 kept a third to a half of theirs.
- **Where a deep rim gives way to a very shallow one**, what is drawn behind it looks melted when
  enlarged. At the photo's own size it does not show.
- **Petals and leaves in the opening of a wheel**, between the spokes, are crossed by the new
  spokes. Only what lies over the rim or tyre is known to be in front.
- **ENVE's G SES 4.5 Pro has shiny spokes** that partly fade into its picture's pale backdrop.
- **Some makers show one wheel only.** Where there is no side-on picture of both, one stands in
  for the other at the other's depth: Zipp 303 S, 303 Firecrest, 303 SW and 303 XPLR SW, all Scope
  and all Reserve wheels. Scope's are seen from the brake side.
- **A wheel's own fit is not checked**: axles, freehubs and brake mounts are not in the catalogue.
  Tyre width is the only thing set beside the frame's.
- **Three of Bontrager's wheels have no published tyre sizes**, so they are shown on whatever is on
  the bike. Trek's pages also leave out rim widths, and some of ENVE's do.
- **Where that time goes.** In a desktop Chrome, on the one thread the page is allowed, a photo from
  the side is read in 1 to 2 seconds and traced in about 14 to 18; one from an angle takes 9 to 18 to
  read and then about 18. Each wheel or tyre after that goes on in about a third of a second. It has
  not been timed on a phone. The first photo also
  fetches 19 MB of model and 15 MB of runtime (4 MB packed). The page stays usable meanwhile: the
  work is off its main thread.
- **The first screen of a build with no photos is the drawn sample bike**, which the founder
  called cartoonish. The private preview opens on a maker's picture instead, which a public site may not
  without that maker's permission.
- **All 44 wheels have been looked at on two of the founder's photos**, the road bike on a pale wall
  and the gravel bike on a dark one, and some of them on the other five. That was in a desktop
  Chrome, not on a phone. Every new pairing should be looked at before it is shown to strangers.

The 3D showroom, the makers' photo view and the first ruler. The first three are the
prototype's too, since the port matches it.

- **Shallow rims are misread by the photo ruler.** Under about 35 mm deep (with a 28 mm tyre) the
  rim's inner edge is taken for the rim's edge. The scale then reads 6 to 11% large. The finder
  says it is unsure, so the rider would be asked to place the rings by hand. Most stock alloy
  wheels are this shallow, so this matters before strangers use the photo flow.
- **A wall nearly as dark as the tyre defeats the finder.** With the tyre at brightness 23 of
  255, a wall at 44 or darker loses the tyre's edge and the wheelbase reads about 16% off.
- **On a dim wall (53 to 62) one to five fits in a hundred go wrong**, putting the front wheel
  about 19 px off. Every wrong fit seen was flagged unsure.
- These three are recorded as checks in `packages/core/test/finder/known-limits.test.ts`.
- **None of these has been tried on a real phone, and the first ruler has seen no real photo.**
  Generated photos are easier than real ones. On a phone, add `?perf` to the address to see how long
  each frame of the showroom takes.
- **The photo view's cut is automatic and not perfect.** Looked at closely: a few teeth of a
  chainring or a short run of chain can go missing where they cross a rim, a fragment of an old
  spoke can cling to a stay, and old spokes still show inside a brake rotor. A black frame over a
  black rim is told apart by where it enters and leaves the wheel, not by colour, so its edge
  there is approximate. Every bike and wheel pairing should be looked at before it is shown.
- **The photo view is side-on only, and shows one size**: the one the maker photographed. Tyres,
  cockpit, gears and colours do not change in it; those are drawn in 3D.
- **A wheel photo taken from close looks 1 to 3.5 mm deeper than its maker says.** The app draws
  the rim to the published depth where the cut leaves room, within 1.5 mm otherwise.
- **Specialized's bikes are not in the photo view**, though they are on the try-on screen.
- **The bikes' geometry charts and the groupsets are provisional.** The makers' sites could not be
  opened when those were read, so each number is from a search engine's extract of the page, read
  twice, and the two reads agreed. The Sources sheet marks them provisional. They need reading again
  from the pages before the app goes public. Of the wheels, only the outer widths and spoke counts of
  three of ENVE's and the spoke count of Zipp's 303 XPLR SW still are. Every wheel's depth, weight
  and tyre sizes, and each frame's widest tyre, were read from the makers' own pages: that is all
  the try-on screen shows. Where sources disagreed, the entry's note says so.
- **Canyon prints no fork offset.** For the Aeroad and the Grail it is worked out from the
  chart's own wheelbase, and labelled as worked out.
- **A named bike is not a model of that bike.** It is one of three generic frames on the maker's
  geometry. Its tube shapes, its fork and its cockpit are this app's, so it shows where the
  wheels, saddle and bars sit and how big parts are, not what the maker's frame looks like.
  Bar, stem, saddle height and crank start at ordinary values for the size, not the maker's
  build.
- **Rim lettering is not the makers' decals.** The name is set in the app's own type. ENVE's
  count of three a side was read; for Zipp and Scope the count and place were not, and two a
  side is this app's choice. Logos need the makers' permission.
- **Tyres are drawn as wide as their label**, whatever rim they are on. A wide rim does not yet
  widen the tyre.
- **The drivetrain is generic**: plain derailleurs and cranks, sized by the maker's tooth counts.
  There are no cables. White paint reads flatter than chrome or graphite.
- **The 317 mm rim-edge radius is still an assumption** (311 mm bead seat plus about 6 mm).
- **The prototype's own test files were not available.** Only its five app files were. The
  checks here were rebuilt from the brief's description of them.

## Choices made so far

Each can be changed.

- npm workspaces: `packages/core`, `packages/catalogue`, `packages/sample-bike`, `apps/web`.
  TypeScript 6.0, because the linter does not yet support 7.
- Vitest for unit checks, Playwright for the app in Chrome.
- three.js for the showroom. It sends nothing anywhere.
- MobileSAM, an open segmentation model (Apache 2.0), run on the device with ONNX Runtime Web
  (MIT). Neither sends anything anywhere. The model's files are in the repository, made smaller by
  `tools/segmenter/shrink.py`, and each travels inside a WebAssembly file, because the private
  preview's host serves no `.onnx`. The site's rules now let the page run compiled code of its own.
- A wheel is offered only where the build carries a picture of it. A build from the repository
  alone carries none, so it opens on the bench's Depth tab.
- The row goes from shallow to deep and by nothing else. Nobody can pay for a place in it.
- It opens on the Cervélo S5, on a first visit and wherever nothing was chosen before.
- The first wheel shown is one whose rim looks like no other maker's: Scope's Artech 4.G on a gravel
  bike, Zipp's 454 NSW on a road bike.
- The bike it opens on has the line in the middle, so that both sets of wheels are seen at once. A bike
  picked from the list opens as it is, on its own wheels. A rider's own opens on the new ones, with the line
  a drag away.
- The wordmark is in Mona Sans like the rest. It was in Bonk's pixel type, which readers took for a
  placeholder. Bonk's blue is the one colour.
- Which wheels a rider tried, and up to four of their photos, are kept in their browser and nowhere else.
- A wheel that will not take the tyres on the bike is shown on ones it does take, and not greyed out or
  hidden. The brief's rule holds: the app sets published numbers side by side, and never says a part fits
  or does not.
- 38 mm and wider counts as a gravel tyre, and is drawn with knobs where a road tyre gave way to it. A road
  tyre in a gravel tyre's place is drawn smooth.
- 30 mm for a road wheel and 40 mm for a gravel wheel, where the maker suggests no tyre: about what the
  bikes in the catalogue are sold on.
- `@napi-rs/canvas`, for development only, to draw test photos without a browser.
- Fonts are self-hosted. The site's headers forbid the page from connecting to any other site.
- The page is marked `noindex` until launch, since the name is a working title.
- The showroom opens in chrome, the finish that shows the lighting best, on the sample frame.
- Moving onto another bike picks the size that puts the bar nearest where it was.
- A gravel frame offers 35 to 50 mm tyres, a road frame 25 to 35.
- The Tarmac SL9 is in beside the SL8: it replaced the SL8 in June 2026. The Crux is the Crux 5.

## Waiting on the founder

1. **The try-on screen, with what they asked for on 23 December: yes or no.** It is on the branch
   `claude/try-it-on`, and in a private preview of its own. `main` and the first private preview still open
   on the bench, and stay as they are until the founder says yes.
2. **DT Swiss.** Cleared, but not in: every picture found on its shop pages is taken from
   three-quarters. Its side-on ones are probably on its brand site, `brandplatform.dtswiss.com`,
   which this environment does not allow.
3. **More photos, and the files as the camera made them.** The brief asks for twelve. Seven have
   come, of two bikes, shrunk in sending to about a sixth of a phone photo's pixels. More pixels
   are more millimetres, and other bikes and wheels would show whether the ruler's thresholds hold.
4. **What is on the gravel bike.** Its tyres read about 45 mm tall against a labelled 55.
5. **The founder's photos in the private preview.** Three of the seven are in its list of bikes, after the
   makers' six. The one taken indoors and the three in a garden are not in it: they show a home. Say if any
   should go in or come out. None is in the repository.
6. **Makers' permission before anything public.** The founder approved fetching makers' photos
   for the private preview. They are the makers' property. A public launch needs each maker's
   permission, or a dealer or affiliate agreement that covers its images.
7. **The repository is public.** Makers' and riders' photos are kept out of it. The brief names
   the founder and sets out the business plan, so no copy of it has been added either. Say
   whether to make the repository private.
8. **Shimano's wheels.** Its site refuses automated visits, and was left alone.
9. **Netlify.** Nothing has been deployed. A deploy from the repository would open on the drawn
   sample bike.
10. **From the brief, still open:** the name, the monthly spend cap for Develop, and where saved
    photos live and for how long: for now in the rider's browser, until they or it clears them.

## The 3D trial, and the question it raised

After seeing the photo view the founder said a static image takes away from the idea: the bikes
need to be 3D, without going to the brands or the stores first. A trial tried the one route that
needs neither: a maker's side photo made solid (its own outline, a reasoned thickness, parted
round the wheels like a fork and stays) and worn by the 3D bike. Add `?relief` to the address and
pick the Cervélo S5.

**It does not hold up, and the founder said so.** It is one side of the bike shown on both. From
the non-drive side there is a second set of chainrings, chain, cassette and rear derailleur, the
brake rotors show on both sides of each wheel, and the down-tube logo reads backwards. From the
front the bar is a flat plate with one shifter and the saddle has no width. A side photo holds
none of this, and the handful of other angles a maker publishes would not supply it: a model
that is right from every side needs the maker's own 3D files or a scan of the bike itself. The
trial stays in the code behind its switch. Do not build on it.

The founder then asked the larger question: is this the best product to build, when anyone can
mock up their bike with an AI image tool, and what problem is truly worth solving? Searches on
22 December 2026 (search summaries, not every page read in full) found:

- General AI image tools already put a chosen wheel on a photo of a car, and tools sold for that
  exist. One published test reports a reference wheel copied closely. Nothing found promises the
  size of what is drawn, and such tools redraw the picture, so details outside the part can drift.
- Compatibility databases and build planners for bikes exist (Bike Matrix, Bikologi), and
  geometry comparison is well served (99 Spokes and several calculators).
- No bike tool was found that shows parts at true scale on a rider's own photo: the same result
  as the brief's own search. A search cannot prove absence.

The recommendation given to the founder: stop the 3D bikes and return to the brief. That is the
rider's own photo, measured by the ruler, changed only where the part changes, with conflicts
flagged from published numbers. The brief's own reading was that the defensible parts are the
measured ones: the ruler, the verified catalogue and the fit rules. An image model then becomes
the finishing step ("Develop" in the brief), painting the new part inside a mask with the ruler
checking its work. **The founder agreed on 22 December 2026**, and the first screen was rebuilt
around the rider's own photo the same day.

## Next

Suggested order, for the founder to confirm or change.

1. **Try it on a real phone**, with somebody who has not seen it, and shorten the wait on a rider's own
   photo.
2. **Prices**, so that a comparison can weigh money too. Where they would come from is the founder's
   choice: makers' own pages, a shop, or an affiliate agreement.
3. **A different wheel front and rear.**
4. **Steady the ruler**, with more real photos: which line is where tyre meets rim, the wheelbase
   for a camera that stood close, and rims seen from an angle.
5. **DT Swiss**, and any wheel a rider asks for that is not there.
6. **Handlebars and cockpits, then groupsets**, on the photo. A crank or bar is not flat to the
   camera the way a wheel is, so these are harder than wheels and may need a paid image service
   ("Develop" in the brief): that needs the founder's say-so, a key and a spend cap.
7. **Read the rest of the catalogue again from the makers' pages**: the bikes' geometry charts,
   the groupsets and a few wheels' widths and spoke counts are still from search extracts.
