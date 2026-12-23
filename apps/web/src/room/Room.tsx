import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { photoFromFile } from '../tryon/photo.ts';
import { ownOf, type TheBike } from '../tryon/useBike.ts';
import { useNotice } from '../ui/useNotice.ts';
import { AllWheels } from './AllWheels.tsx';
import { arrange, rowBeside, type BikeIn, type Room as Space } from './arrange.ts';
import { BikeSheet, calledBy, shortFor } from './BikeSheet.tsx';
import { Details } from './Details.tsx';
import { Facts } from './Facts.tsx';
import { Camera, Chevron, Send } from './icons.tsx';
import { LineUp } from './LineUp.tsx';
import { follow, forget, isOwn, notes, ownKey } from './memory.ts';
import { isMoving } from './motion.ts';
import { pictureOf } from './picture.ts';
import { bikeIn, guessIn, ringsOf } from './place.ts';
import { Stage, type Sweep } from './Stage.tsx';
import { TakeAway, type Keepsake } from './TakeAway.tsx';
import { useBox } from './useBox.ts';
import { useRow } from './useRow.ts';
import { WhichBike } from './WhichBike.tsx';
import { messageOf, noteOf, type OnBike, type Said } from './words.ts';
import { AS_PHOTOGRAPHED, useWorkshop, type Workshop } from './workshop.ts';
import './room.css';

/*
 * The first screen, and nearly all of the app: a bike, and wheels to try on it.
 *
 * The bike is in its photo, on the wheels it was photographed with and on the ones picked, with a line
 * between the two. The wheels to choose from stand in a row on the floor in front of it: the one in the
 * middle is on the bike, with its maker's numbers under it. It opens on an example, and one button puts the
 * rider's own bike there.
 */

/**
 * On most screens the words stand over and under the bike and the row. From this size on they stand beside
 * them; and on a low one, such as a phone on its side, the bike has one side and all else the other.
 */
const WIDE = { W: 900, H: 540 };
const LOW = { W: 560, across: 1.2 };
/** How much of its width the bike has there, what the words need, and what is kept clear over and under it. */
const BESIDE = {
  wide: { share: 0.6, words: 360, head: 24, foot: 48 },
  low: { share: 0.56, words: 330, foot: 8 },
};
/** A photo that is not here yet is taken to be an upright one, so that the screen has its shape at once. */
const UPRIGHT = { W: 1350, H: 1800 };

type Opened = 'wheels' | 'own' | 'bikes' | 'name' | 'details' | 'take' | null;

/** What can go wrong, and what to do about it. */
const TROUBLE = {
  tracing: 'The wheels could not be put on this photo.',
  picture: 'This wheel’s picture could not be fetched. Try again',
  gone: 'Your photo is no longer here. Bring it again',
  unfinished: 'Your photo is not measured yet. Go on with it',
};

/** The one thing to press, at each point. */
const SAYS = {
  photo: 'Use a photo of my bike',
  another: 'Use another photo',
  own: 'Which wheels are on it now?',
  name: 'Which bike is it?',
  again: 'Try again',
  take: 'Save or send this',
};

/**
 * The bike as the layout needs it, and where everything goes on a screen of this size.
 *
 * @param stated where the bike is, for a photo it was worked out for beforehand
 */
function useLaid({ photo, reading, measure, status }: TheBike, stated: BikeIn | undefined, room: Space) {
  const { W, H, head, foot, short, bar, alone } = room;
  const place = useMemo(() => {
    if (stated) return stated;
    if (photo && reading && measure) return bikeIn(photo, reading, measure);
    // where a closer look is needed the bike may be anywhere: all of the photo is shown
    return guessIn(photo ?? UPRIGHT, status === 'closer' || status === 'lost');
  }, [photo, reading, measure, stated, status]);
  const laid = useMemo(
    () => arrange({ W, H, head, foot, short, bar, alone }, place),
    [W, H, head, foot, short, bar, alone, place],
  );
  return { place, laid };
}

export function Room({ on }: { on: TheBike }) {
  const kept = useSyncExternalStore(follow, notes);
  const { key, photo, status, reading, measure, tracing, bare, choices, ownTyre } = on;
  const mine = isOwn(key);
  const { notice, say } = useNotice();
  const picker = useRef<HTMLInputElement>(null);
  /** The bike the photo being chosen is of, where it is one that wheels were tried on before. */
  const photoOf = useRef<string | null>(null);
  const [sheet, setSheet] = useState<Opened>(null);
  const [keepsake, setKeepsake] = useState<Keepsake | null>(null);
  /** What the rider was asked for while their photo was worked on, whether or not they said. */
  const [askedFor, setAskedFor] = useState<readonly string[]>([]);
  /** How often they have asked again for a wheel's picture that did not come. */
  const [retries, setRetries] = useState(0);

  // --- the wheels to choose from, put on the bike before they are asked for, the one in the middle first ---

  const { use, own, before, row, picked, set, near, isTheirs, chosen, look, startOver } = useRow(on);
  const shop = useWorkshop(
    { bare, ownTyre, choices },
    near.filter((id) => id !== own?.id),
    isMoving,
    status === 'ready',
  );
  const fitting = isTheirs ? AS_PHOTOGRAPHED : (shop?.get(picked ?? '') ?? null);
  /** The bike some wheels have been on already: while the next are made ready, those stay. */
  const [worn, setWorn] = useState<Workshop | null>(null);
  if (fitting && shop && !isTheirs && worn !== shop) setWorn(shop);
  const compares = !isTheirs && shop !== null && (fitting !== null || worn === shop);

  // --- the line between before and after ---

  const [sweep, setSweep] = useState<Sweep>({ to: 1, n: 0 });
  const opened = useRef<Workshop | null>(null);
  useEffect(() => {
    if (!compares || opened.current === shop) return;
    opened.current = shop;
    // an example shows both at once, so that nobody has to be told what this is; their own bike, and one
    // they have picked a wheel for already, the new ones
    setSweep(({ n }) => ({ to: mine || chosen ? 0 : 0.5, n: n + 1 }));
  }, [compares, shop, mine, chosen]);

  const pick = useCallback(
    (id: string) => {
      look(id);
      setSweep(({ n }) => ({ to: 0, n: n + 1 }));
    },
    [look],
  );

  // --- where everything goes ---

  const root = useRef<HTMLDivElement>(null);
  const over = useRef<HTMLElement>(null);
  const under = useRef<HTMLElement>(null);
  const { w: W, h: H } = useBox(root);
  const overH = useBox(over).h;
  const underH = useBox(under).h;
  const shape =
    W >= WIDE.W && H >= WIDE.H ? 'wide' : W >= LOW.W && W > LOW.across * H ? 'low' : ('tall' as const);
  const { share, words } = BESIDE[shape === 'low' ? 'low' : 'wide'];
  const panel = shape === 'tall' ? W : Math.min(Math.round(W * share), W - words);
  const head = shape === 'wide' ? BESIDE.wide.head : overH;
  const foot = shape === 'tall' ? underH : BESIDE[shape].foot;
  const rings = useMemo(() => reading && ringsOf(reading), [reading]);
  const sample = on.samples.find((one) => one.image === key);
  const { place, laid } = useLaid(on, sample?.place, {
    W: panel,
    H,
    head,
    foot,
    short: shape === 'wide' ? 0 : undefined,
    bar: mine,
    alone: shape === 'low',
  });
  const { wheel, stand } = shape === 'low' ? rowBeside({ W: W - panel, H, foot: underH }) : laid;

  // --- what is said ---

  const onBike: OnBike = {
    use,
    bike: on.bike,
    size: on.size?.id,
    tyre: ownTyre,
    widestMm: on.widestMm,
    own,
    depth: own
      ? { front: own.front.depthMm.value, rear: own.rear.depthMm.value }
      : // the first reading is a rough one: nothing is said of it until the bike has been measured
        measure && tracing.state !== 'working'
        ? { front: on.asRead('front'), rear: on.asRead('rear') }
        : null,
  };
  const trouble =
    tracing.state === 'failed'
      ? 'tracing'
      : picked && shop?.lacks(picked)
        ? 'picture'
        : on.left && on.left.key === kept.last
          ? on.left.here
            ? 'unfinished'
            : 'gone'
          : null;
  const said: Said = trouble
    ? { text: TROUBLE[trouble], flag: false }
    : ((set && noteOf(set, onBike)) ?? { text: 'What to check before you buy', flag: false });
  const lost = status === 'lost';
  /** Whether a photo the rider has picked is being opened, which takes a phone a moment. */
  const [taking, setTaking] = useState(false);
  /** How far the rider's own photo has got, and what is being done to it. */
  const working = taking
    ? { text: 'Opening your photo' }
    : status === 'reading'
      ? { text: 'Finding the wheels', share: 0.3 }
      : status === 'closer'
        ? { text: 'Looking closer', share: 0.3 + 0.7 * on.looked }
        : status === 'ready' && tracing.state === 'working'
          ? { text: 'Measuring', share: tracing.share, onWheels: true }
          : null;
  /** While that goes on there is time to say what makes the comparison exact. */
  const asks = (what: 'own' | 'name') => working && !taking && !askedFor.includes(`${key}/${what}`);
  /** The one thing to press. */
  const next = !mine
    ? 'photo'
    : asks('own') && !own
      ? 'own'
      : asks('name') && !on.bike
        ? 'name'
        : trouble === 'tracing'
          ? 'again'
          : lost || status === 'failed' || isTheirs
            ? 'another'
            : 'take';

  // --- what the rider does ---

  /** Puts a sheet away. What it asked for is not asked for again. */
  const put = (which: Opened) => {
    setSheet((was) => (was === which ? null : was));
    setAskedFor((was) => [...was, `${key}/${which}`]);
  };
  /**
   * Opens the phone's own way of taking or finding a photo, and gets ready for what comes back: a new
   * bike, or one whose photo is no longer here, which goes on with the wheels it had.
   */
  const bring = (again?: string) => {
    photoOf.current = again ?? null;
    on.warm();
    picker.current?.click();
  };
  const take = async (file: File) => {
    const id = photoOf.current ?? ownKey();
    photoOf.current = null;
    setSheet(null);
    setTaking(true);
    const opened = await on.open(photoFromFile(file).then((photo) => ({ key: id, photo })));
    setTaking(false);
    if (!opened) say('That file could not be opened as a photo.');
  };
  const goTo = async (id: string) => {
    setSheet(null);
    if (id === key) return;
    const to = on.samples.find((one) => one.image === id);
    const kept = to ? null : await ownOf(id);
    if (to) void on.openSample(to);
    else if (kept) void on.open(kept);
    else say('That photo is no longer kept on this device.');
  };
  const pointed = async (x: number, y: number) => {
    if ((await on.pointOut(x, y)) === 'nothing')
      say('No wheel could be made out there. Tap each one in its middle.');
  };
  /** What the line under the numbers does: puts right what went wrong, or says more. */
  const act = () => {
    if (trouble === 'tracing') on.traceNow();
    else if (trouble === 'picture') {
      setRetries((n) => n + 1);
      shop?.again();
    } else if (trouble === 'gone') bring(on.left?.key);
    else if (trouble === 'unfinished' && on.left) void goTo(on.left.key);
    else setSheet('details');
  };
  const takeAway = async () => {
    setSheet('take');
    setKeepsake(null);
    if (!photo || !set || !fitting) return;
    const note = noteOf(set, onBike)?.text;
    const blob = await pictureOf({ photo, place, fitting, set, note, own }).catch(() => null);
    if (!blob) return;
    const file = new File([blob], 'fitting-room.jpg', { type: blob.type });
    setKeepsake({ file, url: URL.createObjectURL(blob) });
  };

  const press = () => {
    if (next === 'own' || next === 'name') setSheet(next);
    else if (next === 'again') on.traceNow();
    else if (next === 'take') void takeAway();
    else bring();
  };

  /** Whether it is known where the bike goes: until then the screen has its shape, and nothing moves in it. */
  const ready = W > 0 && overH > 0 && (photo !== null || sample?.place !== undefined || status === 'failed');
  return (
    <div
      ref={root}
      className="room"
      data-mine={mine}
      data-shape={shape}
      data-testid="room"
      style={{
        ['--edge' as string]: `${laid.edge}px`,
        ['--panel' as string]: `${panel}px`,
        ['--stand' as string]: `${stand}px`,
        ['--head' as string]: `${head}px`,
      }}
    >
      {!ready && <i className="to-come" />}
      {ready && (
        <>
          <Stage
            photo={photo}
            soft={sample?.soft}
            size={place}
            at={laid}
            W={panel}
            head={head}
            rings={rings}
            fitting={fitting}
            compares={compares}
            sweep={sweep}
            state={
              lost
                ? { text: on.taps.length ? 'Now the other wheel' : 'Tap both wheels in your photo' }
                : status === 'failed'
                  ? { text: 'The photo could not be opened' }
                  : working
            }
            onPoint={lost ? (x, y) => void pointed(x, y) : undefined}
            points={on.taps}
            label={photo ? `${photo.label}, as it was photographed.` : ''}
          />
          <i className="room-scrim" />
        </>
      )}
      <header ref={over} className="over">
        <span className="mark">fitting room</span>
        <button
          type="button"
          className="which"
          onClick={() => setSheet('bikes')}
          aria-label={`${calledBy(key, on)}. Other bikes`}
          data-testid="bikes"
        >
          {shortFor(key, on)}
          <Chevron />
        </button>
        {!mine && (
          <h1>
            See new wheels
            <br /> on your bike
            <br /> before you buy.
          </h1>
        )}
      </header>
      {ready && row.length > 0 && (
        <LineUp
          row={row}
          picked={picked}
          own={own?.id}
          size={wheel}
          W={shape === 'low' ? W - panel : panel}
          retries={retries}
          onPick={pick}
        />
      )}
      <section ref={under} className="under" aria-label="The wheels in the middle">
        {set && <Facts set={set} note={said} onNote={act} onAll={() => setSheet('wheels')} />}
        <div className="acts">
          <button
            type="button"
            className="go"
            disabled={next === 'take' && !fitting}
            onClick={press}
            data-testid="main"
          >
            {next === 'take' ? <Send /> : (next === 'photo' || next === 'another') && <Camera />}
            {SAYS[next]}
          </button>
          {(next === 'take' || next === 'again') && (
            <button type="button" className="go round" aria-label="Use another photo" onClick={() => bring()}>
              <Camera />
            </button>
          )}
        </div>
      </section>
      <input
        ref={picker}
        type="file"
        accept="image/*"
        className="visually-hidden"
        tabIndex={-1}
        aria-label="A photo of your bike, taken from the side"
        data-testid="picker"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void take(file);
        }}
      />

      <AllWheels
        title="All wheels"
        open={sheet === 'wheels'}
        choices={choices}
        use={use}
        tried={before}
        picked={picked}
        onPick={(id) => {
          setSheet(null);
          if (id) pick(id);
        }}
        onClose={() => put('wheels')}
      />
      <AllWheels
        title="Which wheels are on it now?"
        open={sheet === 'own'}
        choices={choices}
        use={use}
        picked={own?.id}
        unsure="Not here, or not sure"
        onPick={(id) => {
          on.tell({ wheels: id });
          put('own');
        }}
        onClose={() => put('own')}
      />
      {set && (
        <Details
          set={set}
          on={onBike}
          choices={choices}
          open={sheet === 'details'}
          onWheels={() => setSheet('own')}
          onClose={() => put('details')}
        />
      )}
      <BikeSheet
        on={on}
        open={sheet === 'bikes'}
        onOpen={(id) => void goTo(id)}
        onPhoto={bring}
        onName={() => setSheet('name')}
        onWheels={() => setSheet('own')}
        onForget={() => {
          void forget();
          startOver();
          setSheet(null);
          say('Forgotten: nothing of your bikes is kept.');
        }}
        onClose={() => put('bikes')}
      />
      <WhichBike on={on} open={sheet === 'name'} onClose={() => put('name')} />
      <TakeAway
        open={sheet === 'take'}
        picture={keepsake}
        message={set ? messageOf(set, onBike) : ''}
        onClose={() => {
          put('take');
          if (keepsake) URL.revokeObjectURL(keepsake.url);
          setKeepsake(null);
        }}
      />
      <p className="notice" role="status" hidden={!notice}>
        {notice}
      </p>
    </div>
  );
}
