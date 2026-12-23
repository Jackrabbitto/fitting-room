/*
 * Runs before the app where the private preview is shown as a page on claude.ai.
 *
 * There the app sits in another site's frame, where a page may not save a file, and where an iPhone
 * drops whatever a page has kept as soon as the browser is closed. The site has ways of its own for
 * both, and this hands them to the app: see `hand.ts` and `memory.ts` in `apps/web/src/room`. Which
 * wheels a rider has tried, and what they have said of their bike, is kept in a place only they can read.
 * Photos and their tracing are not sent there.
 */
(() => {
  const { claude } = window;
  if (!claude?.use) return;

  void claude.use('downloads').then((downloads) => {
    if (downloads) window.handOver = (file) => downloads.save({ filename: file.name, data: file });
  });

  const place = Promise.all([claude.use('db'), claude.use('user')]).then(async ([db, user]) => {
    const id = await user?.id();
    if (!db || !id) throw new Error('Nothing can be kept here.');
    return db.doc(`data/users/${id}/fitting-room`);
  });
  const soon = (ms) => new Promise((done) => setTimeout(done, ms));

  /** What is kept there, and what is to be: one is written at a time, and only the latest. */
  let kept = null;
  let wanted = null;
  let writing = false;
  const write = async () => {
    if (writing) return;
    writing = true;
    try {
      while (wanted !== kept) {
        const text = wanted;
        await (await place).set({ text });
        kept = text;
      }
    } catch {
      // it is still in this browser, and goes there with the next wheel that is tried
    }
    writing = false;
  };

  const read = async () => {
    const notes = await place;
    let found = await notes.get();
    // "nothing" from a copy that may be old does not mean that there is nothing
    for (let n = 0; !found.exists && found.metadata?.fromCache && n < 8; n++) {
      await soon(500);
      found = await notes.get();
    }
    if (!found.exists && found.metadata?.fromCache) throw new Error('It is not known what is kept.');
    const { text } = found.exists ? found.data() : {};
    kept = wanted = typeof text === 'string' ? text : null;
    return kept;
  };
  // asked for at once: by the time the app is here to want it, it may have come
  const found = read();
  found.catch(() => undefined);

  window.keeper = {
    read: () => found,
    write: (text) => {
      wanted = text;
      void write();
    },
  };
})();
