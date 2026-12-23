import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { NameBike } from '../tryon/NameBike.tsx';
import { YOURS } from '../tryon/own.ts';
import { PhotoView } from '../tryon/PhotoView.tsx';
import { photoFromFile } from '../tryon/photo.ts';
import { bikeBox, wheelBox } from '../tryon/reading.ts';
import { ownOf, sampleOf, type TheBike } from '../tryon/useBike.ts';
import { useNotice } from '../ui/useNotice.ts';
import { BikeSheet, calledBy } from './BikeSheet.tsx';
import { Layer, NONE, nothing } from './Layer.tsx';
import { follow, forget, isOwn, note, notes, notesOn, ownKey } from './memory.ts';
import { pictureOf } from './picture.ts';
import {
  answerTo,
  begin,
  champion,
  depthsOf,
  depthWords,
  keep,
  meetTwo,
  nextQuestion,
  onward,
  ORDER,
  seenIn,
  settle,
  titleOf,
  wentFrom,
  type Asked,
  type Case,
  type Own,
  type Round,
  type Side,
} from './questions.ts';
import { SideRow } from './SideRow.tsx';
import { TakeAway, type Keepsake } from './TakeAway.tsx';
import { usePictures } from './usePictures.ts';
import { WheelPicker } from './WheelPicker.tsx';
import { beforeYouBuy, factsOf, messageOf, type OnBike } from './words.ts';
import './settle.css';

/*
 * The first screen: a bike, and a question worth money about it.
 *
 * Two real wheels at a time, in the same spot on the bike. The rider flips between them and keeps one
 * by eye, and only then sees which they were: the depth, the weight and the limits. The one kept meets
 * the next, and the last to come is always the rider's own, so "keep your wheels" is an answer like any
 * other. The next question starts from the wheel that was kept, on this visit or the next.
 *
 * Which wheels meet is worked out in questions.ts and what is said of them in words.ts. The photo is
 * read, traced and drawn as it is on the bench (TryOn.tsx), which is behind the bike's own button.
 */

/** Where a question has got to. */
type Stage = 'asking' | 'choosing' | 'kept' | 'answered';
type Opened = 'bikes' | 'name' | 'own' | 'two' | 'take' | null;

/** Close about the bike, so that its wheels are as big as a phone can show them: no saddle stands higher. */
const ROOM = { beside: 0.1, above: 2.3 };

/** A road tyre is narrower than this, and a gravel one is not. */
const GRAVEL_FROM_MM = 38;

const dateHere = () => new Date().toLocaleDateString('sv-SE');
const toss = () => Math.random();

/** Keeps a second tap, meant for what was under the thumb a moment ago, from answering what has just come there. */
function tapGuard(ms: number) {
  let at = -Infinity;
  return {
    moved: () => {
      at = performance.now();
    },
    steady: () => performance.now() - at > ms,
  };
}

/** The wheels on the bike, as far as anyone has said or the photo shows. */
function ownWheels(on: TheBike): Own {
  const set = on.choices.find((one) => one.set.id === on.known.wheels)?.set;
  const gravel = on.bike
    ? on.bike.family === 'gravel'
    : set && set.use !== 'both'
      ? set.use === 'gravel'
      : (on.ownTyre?.mm ?? 0) >= GRAVEL_FROM_MM;
  const read = on.measure && {
    front: Math.round(on.asRead('front')),
    rear: Math.round(on.asRead('rear')),
  };
  return {
    use: gravel ? 'gravel' : 'road',
    id: set?.id,
    depth: set ? depthsOf(set) : read,
    weightG: set?.weightG?.value,
  };
}

export function Settle({ on }: { on: TheBike }) {
  const kept = useSyncExternalStore(follow, notes);
  const { key, photo, status, reading, tracing, bare, choices } = on;
  const { settled, open: live } = notesOn(key);
  const [today, setToday] = useState(dateHere);
  // a phone keeps a page open for days: coming back to it is another visit
  useEffect(() => {
    const back = () => setToday(dateHere());
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  /** The question the rider asked for, where it is not the one that comes up by itself. */
  const [wanted, setWanted] = useState<{ key: string; q: Asked } | null>(null);
  const [asking, setAsking] = useState(false);
  const [sheet, setSheet] = useState<Opened>(null);
  const [close, setClose] = useState(false);
  /** What the rider was asked for while their photo was worked on, whether or not they said. */
  const [askedFor, setAskedFor] = useState<readonly string[]>([]);
  const [keepsake, setKeepsake] = useState<Keepsake | null>(null);
  const { notice, say } = useNotice();
  const picker = useRef<HTMLInputElement>(null);
  /** The bike the photo being chosen is of, where it is one there are answers for already. */
  const photoOf = useRef<string | null>(null);
  const stack = useRef<HTMLDivElement>(null);

  // --- the question, and where it has got to ---

  const own = ownWheels(on);
  const all: Case = { own, pool: choices.map(({ set }) => set), before: settled, today };
  const next = nextQuestion(all);
  const q = wanted && wanted.key === key ? wanted.q : next;
  const fresh = live || !key ? null : begin(q, all);
  const open = live ?? (fresh && { round: fresh, before: settled.length });
  /** Everything as it was when this question was asked: what it is worked out and answered from. */
  const c: Case = open ? { ...all, before: settled.slice(0, open.before) } : all;
  const round = open?.round ?? null;
  const last = round?.duels.at(-1) ?? null;
  const then = round && last?.kept ? onward(round, c) : null;
  /** A photo the rider has just brought is asked about in their own words: nothing is asked for them. */
  const theirs = isOwn(key) && !live && !settled.length && wanted?.key !== key;
  const stage: Stage =
    asking || theirs || !last ? 'asking' : !last.kept ? 'choosing' : then ? 'kept' : 'answered';
  const against = last !== null && last.b === YOURS;
  const answer = round && stage === 'answered' ? answerTo(round, c) : null;
  const onBike: OnBike = {
    bike: on.bike,
    size: on.size?.id,
    tyre: on.ownTyre,
    widestMm: on.widestMm,
  };

  // --- which of the two is in view ---

  const duel = `${on.opened}/${q}/${settled.length}/${round?.duels.length}/${last?.a}/${last?.b}/${stage === 'answered'}`;
  const [look, setLook] = useState<{ duel: string; showing: Side; seen: Side[] } | null>(null);
  const begun = (last && (stage === 'answered' ? last.kept : last.a)) ?? YOURS;
  const { showing, seen } = look?.duel === duel ? look : { showing: begun, seen: [begun] };
  const inView: Side = stage === 'asking' ? YOURS : showing;
  const other = last && (inView === last.a ? last.b : last.a);
  const show = (side: Side) => setLook({ duel, showing: side, seen: [...new Set([...seen, side])] });

  // --- the wheels, drawn one after the other before they are asked for ---

  const coming = then?.duels.at(-1)?.b ?? round?.then[0];
  const wanting = [last?.a, last?.b, coming].filter((s) => s && s !== YOURS).join(' ');
  const toDraw = useMemo(
    () => wanting.split(' ').flatMap((id) => choices.find(({ set }) => set.id === id) ?? []),
    [wanting, choices],
  );
  const { pictures, missing, again } = usePictures(toDraw);
  const [drawn, setDrawn] = useState<readonly string[]>([]);
  const onDrawn = useCallback(
    (id: string, on: boolean) => setDrawn((was) => [...was.filter((one) => one !== id), ...(on ? [id] : [])]),
    [],
  );
  const layerId = (side: Side) => `${on.opened}.${on.found}.${side}`;
  const isDrawn = (side: Side) => side === YOURS || (bare !== null && drawn.includes(layerId(side)));
  const undrawn = toDraw.findIndex(({ set }) => !isDrawn(set.id));
  const layers = undrawn < 0 ? toDraw : toDraw.slice(0, undrawn + 1);
  const both = last !== null && isDrawn(last.a) && isDrawn(last.b);

  const frame = useMemo(() => {
    if (!photo || !reading) return null;
    // which way the bike faces is known once it has been traced; until then, the usual way
    return close
      ? wheelBox(photo, on.facesLeft ? reading.left : reading.right)
      : bikeBox(photo, reading, ROOM);
  }, [photo, reading, close, on.facesLeft]);

  // --- what the rider does ---

  const [{ moved, steady }] = useState(() => tapGuard(350));

  const write = (round: Round, ended = false) => {
    if (!key || !open) return;
    note(key, {
      open: { round, before: open.before },
      ...(ended ? { settled: [...settled, settle(round, c, today)] } : {}),
    });
  };
  const choose = (side: Side) => {
    if (!round) return;
    moved();
    const chosen = keep(round, side);
    write(chosen, onward(chosen, c) === null);
  };
  const goOn = () => {
    if (!then) return;
    moved();
    write(then);
    // the newcomer comes into view at once: the one it meets was there a moment ago
    const { a, b } = then.duels.at(-1)!;
    setLook({
      duel: `${on.opened}/${q}/${settled.length}/${then.duels.length}/${a}/${b}/false`,
      showing: b,
      seen: [a, b],
    });
  };
  /** Whether a question has been begun and not yet answered. */
  const halfWay = live && last && (!last.kept || then) ? live.round.q : null;
  const ask = (what: Asked) => {
    if (!key) return;
    moved();
    setAsking(false);
    if (what === halfWay) return; // it goes on from where it was left
    if (live) note(key, { open: undefined });
    setWanted({ key, q: what });
    setLook(null);
  };
  const askTwo = (ids: string[]) => {
    if (!key) return;
    moved();
    note(key, { open: { round: meetTwo([ids[0], ids[1]], toss()), before: settled.length } });
    setWanted(null);
    setAsking(false);
    setLook(null);
    setSheet(null);
  };
  const nameOwn = (id: string | undefined) => {
    // a question this wheel was part of starts again: it cannot meet itself
    if (key && live && id && [...seenIn([live.round]), ...live.round.then].includes(id))
      note(key, { open: undefined });
    on.tell({ wheels: id });
    put('own');
  };
  /** The big button says one thing after another in one place: a press meant for the last does not count. */
  const pressed = (act: () => void) => () => {
    if (steady()) act();
  };
  /** Puts a sheet away. What it asked for is not asked for again. */
  const put = (which: Opened) => {
    setSheet((was) => (was === which ? null : was));
    setAskedFor((was) => [...was, `${key}/${which}`]);
  };
  const reset = () => {
    setSheet(null);
    setAsking(false);
    setWanted(null);
    setClose(false);
  };
  /**
   * Opens the phone's own way of taking or finding a photo, and gets ready for what comes back: a new
   * bike, or one whose photo is no longer here, which goes on from what was settled on it.
   */
  const bring = (again?: string) => {
    photoOf.current = again ?? null;
    on.warm();
    picker.current?.click();
  };
  const take = async (file: File) => {
    const id = photoOf.current ?? ownKey();
    photoOf.current = null;
    reset();
    if (!(await on.open(photoFromFile(file).then((p) => ({ key: id, photo: p })))))
      say('That file could not be opened as a photo.');
  };
  const goTo = async (id: string) => {
    reset();
    if (id === key) return;
    const sample = on.samples.find((one) => one.image === id);
    if (sample) {
      void on.open(sampleOf(sample));
      return;
    }
    const mine = await ownOf(id);
    if (mine) void on.open(mine);
    else say('That photo is no longer kept on this device.');
  };
  const pointed = async (x: number, y: number) => {
    if ((await on.pointOut(x, y)) === 'nothing')
      say('No wheel could be made out there. Tap the middle of each wheel, one after the other.');
  };
  const takeAway = async () => {
    setSheet('take');
    setKeepsake(null);
    if (!round || !answer || !last) return;
    const view = (side: Side) =>
      stack.current?.querySelector<HTMLCanvasElement>(`[data-side="${side}"] canvas`) ?? null;
    const sides = [last.a, last.b].flatMap((side) => {
      const canvas = view(side);
      return canvas ? [{ view: canvas, facts: factsOf(side, c, onBike), kept: side === last.kept }] : [];
    });
    const blob = await pictureOf(titleOf(round, c), answer.title, sides).catch(() => null);
    if (!blob) return;
    const file = new File([blob], 'fitting-room.jpg', { type: blob.type });
    setKeepsake({ file, url: URL.createObjectURL(blob) });
  };

  // --- what it says ---

  const lost = status === 'lost';

  const letterOf = (side: Side) => (side === last?.a ? 'A' : 'B');
  /**
   * Whether a side may be named: it has been picked for or against, or it is the rider's own. Two wheels
   * the rider named themselves are not told apart, however well they are known, until one is kept.
   */
  const met = [...(round?.q === 'mine' ? [] : c.before), { duels: round?.duels.slice(0, -1) ?? [] }];
  const known = (side: Side) => side === YOURS || stage !== 'choosing' || seenIn(met).has(side);
  const nameOf = (side: Side) => factsOf(side, c, onBike).full;

  /** What led to the question: the wheels it starts from, or those the bike has. */
  const before = c.before.at(-1);
  const had = c.before.some((one) => one.q !== 'other') ? champion(c) : null;
  const when =
    before?.q === 'other'
      ? `For ${own.use} you kept`
      : before?.on === today
        ? 'You kept'
        : 'Last time you kept';
  const eyebrow =
    stage === 'answered' && round
      ? titleOf(round, c)
      : stage !== 'asking' && round && round.duels.length > 1
        ? against
          ? 'Now against what you own'
          : `Now against the ${last ? nameOf(last.a) : ''}`
        : had
          ? `${when} ${had === YOURS ? 'your own' : `the ${nameOf(had)}`}`
          : own.depth
            ? `On it now: ${own.id ? `${nameOf(YOURS)}, ` : 'about '}${depthWords(own.depth)} mm`
            : calledBy(key, on);
  const title =
    stage === 'asking' ? 'What do you want to know?' : (answer?.title ?? (round ? titleOf(round, c) : ''));

  /** The first pair anyone meets on this device gets a word of help. No other does. */
  const novice = !Object.values(kept.bikes).some(
    (one) => one.settled.length || (one.open && one.open.round.duels.some((d) => d.kept)),
  );
  const chosen = answer && answer.kept !== YOURS ? c.pool.find(({ id }) => id === answer.kept) : undefined;
  const after = stage === 'answered' ? begin(next, all) : null;
  const working =
    status === 'reading'
      ? 'Measuring by the wheels'
      : status === 'closer'
        ? `Looking closer for the wheels · ${Math.round(on.looked * 100)}%`
        : tracing.state === 'working'
          ? `Tracing your frame, so wheels go in behind it · ${Math.round(tracing.share * 100)}%`
          : null;
  /** While the rider's own photo is being worked on, there is time to say what the answer can use. */
  const waits = stage === 'choosing' && working !== null && isOwn(key);
  const asks = (what: 'own' | 'name') => waits && !askedFor.includes(`${key}/${what}`);
  const askFor = asks('own') && !own.id ? 'own' : asks('name') && !on.bike ? 'name' : null;

  const line = () => {
    if (tracing.state === 'failed')
      return (
        <>
          Your frame could not be traced on this device, so no wheel can go in behind it.{' '}
          <button type="button" className="link" onClick={on.traceNow}>
            Try again
          </button>
        </>
      );
    if (missing)
      return (
        <>
          A wheel’s picture could not be fetched. Check the connection.{' '}
          <button type="button" className="link" onClick={again}>
            Try again
          </button>
        </>
      );
    if (stage === 'kept' && last?.kept && other) {
      const passed = last.kept === last.a ? last.b : last.a;
      const { flag } = factsOf(last.kept, c, onBike);
      return (
        <>
          {wentFrom(last.kept, passed, c)} {flag && <em>{flag}.</em>}{' '}
          <button type="button" className="link" onClick={() => choose(passed)}>
            Change to {letterOf(passed)}
          </button>
        </>
      );
    }
    if (stage === 'choosing' && on.gone && on.gone === kept.last)
      return (
        <>
          {calledBy(on.gone, on)} is no longer kept on this device.{' '}
          <button type="button" className="link" onClick={() => bring(on.gone ?? undefined)}>
            Bring it again
          </button>
        </>
      );
    if (askFor)
      return askFor === 'own'
        ? 'Then the answer can weigh them too.'
        : 'Then each wheel’s tyres can be set beside what your frame is sold as taking.';
    if (stage === 'choosing' && novice)
      return 'Tap the bike to flip between them. Keep the one you’d ride: names and numbers come after.';
    if (stage === 'choosing' && against && !own.id)
      return (
        <button type="button" className="link" onClick={() => setSheet('own')}>
          Name your wheels to compare weight
        </button>
      );
    return null;
  };

  const main = () => {
    if (!last || !other) return null;
    if (stage === 'kept' && then) {
      const { b } = then.duels.at(-1)!;
      return (
        <button type="button" className="main" onClick={pressed(goOn)} data-testid="main">
          {b === YOURS ? 'Now against mine' : round?.q === 'deep' ? 'Next: one in between' : 'Next wheel'}
        </button>
      );
    }
    if (lost)
      return (
        <button type="button" className="main" onClick={() => bring()} data-testid="main">
          Choose another photo
        </button>
      );
    if (askFor)
      return (
        <button type="button" className="main" onClick={() => setSheet(askFor)} data-testid="main">
          {askFor === 'own' ? 'Which wheels are on it now?' : 'Which bike is it?'}
        </button>
      );
    if (!seen.includes(other))
      return (
        <button
          type="button"
          className="main"
          disabled={!isDrawn(other) || !isDrawn(last.a)}
          onClick={() => show(other)}
          data-testid="main"
        >
          See {other === YOURS ? 'mine' : letterOf(other)}
        </button>
      );
    return (
      <button
        type="button"
        className="main"
        disabled={!isDrawn(inView)}
        onClick={pressed(() => choose(inView))}
        data-testid="main"
      >
        {inView === YOURS ? 'Keep mine' : against ? 'I’d swap to these' : `Keep ${letterOf(inView)}`}
      </button>
    );
  };

  const row = (side: Side) => (
    <SideRow
      key={side}
      letter={letterOf(side)}
      facts={known(side) ? factsOf(side, c, onBike) : null}
      state={inView === side && isDrawn(side) ? 'On the bike' : isDrawn(side) ? 'Tap to see' : 'Not on yet'}
      picture={waits && !isDrawn(side) ? choices.find(({ set }) => set.id === side)?.card : undefined}
      brief={stage === 'answered'}
      showing={inView === side}
      kept={stage !== 'choosing' && last?.kept === side}
      onShow={isDrawn(side) ? () => show(side) : undefined}
    />
  );

  return (
    <div className="app settle" data-stage={stage}>
      <header className="top">
        <h1 className="visually-hidden">Fitting Room</h1>
        <button type="button" className="pill bikes" onClick={() => setSheet('bikes')} data-testid="bikes">
          {on.bike ? `${on.bike.maker} ${on.bike.name}` : isOwn(key) ? 'Your photo' : 'Bikes'}
        </button>
        {!theirs && (
          <button
            type="button"
            className="pill"
            aria-pressed={asking}
            onClick={() => setAsking((was) => !was)}
          >
            {asking ? 'Back' : 'Ask another'}
          </button>
        )}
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
      </header>

      <div className="question">
        <p data-testid="eyebrow">{key ? eyebrow : ''}</p>
        <h2 data-testid="question">{key ? title : ''}</h2>
      </div>

      <div className="photo-stage-wrap" ref={stack}>
        {photo && (
          <div className="layer" data-side={YOURS} data-on={inView === YOURS || !isDrawn(inView)}>
            <PhotoView
              photo={photo}
              fitted={null}
              wheels={NONE}
              fronts={null}
              inner={NONE}
              tyres={null}
              original
              rings={null}
              frame={frame}
              taps={on.taps}
              onTap={lost ? (x, y) => void pointed(x, y) : undefined}
              onHold={nothing}
              label={`${photo.label}, as it was photographed.`}
            />
          </div>
        )}
        {photo &&
          bare &&
          layers.map(
            ({ set }) =>
              pictures[set.id] && (
                <Layer
                  key={layerId(set.id)}
                  id={layerId(set.id)}
                  side={set.id}
                  set={set}
                  pictures={pictures[set.id]}
                  bare={bare}
                  photo={photo}
                  ownTyre={on.ownTyre}
                  frame={frame}
                  showing={inView === set.id}
                  onDrawn={onDrawn}
                />
              ),
          )}
        {stage !== 'asking' && other && both && (
          <button
            type="button"
            className="flip"
            aria-label={`Show ${letterOf(other)}`}
            data-testid="flip"
            onClick={() => show(other)}
          />
        )}
        {stage !== 'asking' && last && isDrawn(inView) && (
          <p className="tag" role="status" data-testid="tag">
            <b>{letterOf(inView)}</b>
            {known(inView) ? (
              <span>{nameOf(inView)}</span>
            ) : (
              <i className="visually-hidden"> is on the bike</i>
            )}
          </p>
        )}
        {reading && !lost && (
          <button
            type="button"
            className="pill small closer"
            aria-pressed={close}
            onClick={() => setClose((v) => !v)}
          >
            Closer
          </button>
        )}
        {on.decoding && <p className="stage-note">Opening the photo</p>}
        {!on.decoding && working && (
          <p className="stage-note low" role="status" data-testid="working">
            {working}
          </p>
        )}
        {lost && (
          <p className="stage-note" role="status" data-testid="ask-taps">
            Two wheels could not be made out. Tap the middle of each wheel
            {on.taps.length === 1 ? ': one more' : ''}.
          </p>
        )}
        {status === 'failed' && (
          <p className="stage-note" role="alert">
            That file could not be opened as a photo.
          </p>
        )}
      </div>

      <section className="tray" aria-label="The question">
        {(stage === 'choosing' || stage === 'kept') && last && (
          <div className="duel">
            <div className="sides">
              {row(last.a)}
              {row(last.b)}
            </div>
            <p className="line-of" data-testid="line">
              {line()}
            </p>
            {main()}
          </div>
        )}

        {answer && last && (
          <div className="answer" data-testid="answer">
            <div className="findings">
              <p className="verdict">
                <b>{answer.kept === YOURS ? 'Keep your wheels.' : 'Worth a closer look.'}</b> {answer.text}
              </p>
              <div className="sides">
                {row(last.a)}
                {row(last.b)}
              </div>
              {chosen && (
                <ul className="checks" data-testid="checks">
                  {beforeYouBuy(chosen, c, onBike).map(({ text, flag }) => (
                    <li key={text} className={flag ? 'flagged' : undefined}>
                      {text}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {after && (
              <button type="button" className="main" onClick={pressed(() => ask(next))} data-testid="main">
                <small>Next</small> {titleOf(after, all)}
              </button>
            )}
            <div className="ways">
              <button type="button" className="pill small" onClick={() => bring()}>
                My own photo
              </button>
              <button type="button" className="pill small" onClick={() => setAsking(true)}>
                My own question
              </button>
              <button type="button" className="pill small" onClick={() => void takeAway()}>
                Save or send
              </button>
            </div>
          </div>
        )}

        {stage === 'asking' && key && (
          <ul className="lines asks" data-testid="asks">
            {ORDER.map((one) => {
              const could = begin(one, all);
              const was = settled.filter((s) => s.q === one).at(-1);
              if (!could && one !== 'light') return null;
              return (
                <li key={one}>
                  <button type="button" className="line" onClick={() => (could ? ask(one) : setSheet('own'))}>
                    <span>{could ? titleOf(could, all) : 'Can I get this look lighter?'}</span>
                    {!could ? (
                      <small>{own.id ? 'None here is' : 'Name your wheels first'}</small>
                    ) : one === halfWay ? (
                      <small>Half way</small>
                    ) : (
                      was && <small>{was.said}</small>
                    )}
                  </button>
                </li>
              );
            })}
            <li>
              <button type="button" className="line" onClick={() => setSheet('two')}>
                <span>Any two wheels, side by side</span>
              </button>
            </li>
          </ul>
        )}
      </section>

      <BikeSheet
        on={on}
        open={sheet === 'bikes'}
        own={own.id ? nameOf(YOURS) : own.depth ? 'Not named' : 'Not read yet'}
        onOpen={(id) => void goTo(id)}
        onPhoto={bring}
        onName={() => setSheet('name')}
        onWheels={() => setSheet('own')}
        onForget={() => {
          void forget();
          reset();
          say('Forgotten: nothing of your bikes is kept.');
        }}
        onClose={() => setSheet((was) => (was === 'bikes' ? null : was))}
      />
      <NameBike on={on} open={sheet === 'name'} onClose={() => put('name')} />
      <WheelPicker
        title="Which wheels are on it?"
        open={sheet === 'own'}
        choices={choices}
        first="Not listed"
        many={1}
        use={own.use}
        onDone={([id]) => nameOwn(id === YOURS ? undefined : id)}
        onClose={() => put('own')}
      />
      <WheelPicker
        title="Pick two to compare"
        open={sheet === 'two'}
        choices={choices.filter(({ set }) => set.id !== own.id)}
        first="Your own"
        many={2}
        use={own.use}
        onDone={askTwo}
        onClose={() => setSheet((was) => (was === 'two' ? null : was))}
      />
      <TakeAway
        open={sheet === 'take'}
        picture={keepsake}
        message={round && answer ? messageOf(round, c, onBike) : ''}
        onClose={() => {
          setSheet((was) => (was === 'take' ? null : was));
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
