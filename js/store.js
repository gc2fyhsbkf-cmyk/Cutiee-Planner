/* Data model + persistence (localStorage). Exposes window.ChoreStore. */
(function (root) {
  'use strict';
  const D = root.ChoreDates;
  const KEY = 'chore-tiles:v1';
  const UNITS = ['days', 'weeks', 'months'];
  const HEX = /^#[0-9a-f]{6}$/i;
  /** A tile's own text style (font, size, bold/italic/underline, colour), or null to use the app-wide one. */
  function cleanText(t) {
    if (!t || typeof t !== 'object' || !t.custom) return null;
    return {
      custom: true, font: /^[a-z]{2,20}$/.test(t.font) ? t.font : 'system',
      size: Math.max(60, Math.min(200, Math.round(Number(t.size) || 100))),
      bold: !!t.bold, italic: !!t.italic, underline: !!t.underline, color: HEX.test(t.color) ? t.color : ''
    };
  }
  const SIZES = ['small', 'medium', 'wide', 'tall', 'large'];
  const LEVELS = [
    { id: 'quick', label: 'Quick tidy', short: 'Quick', emoji: '🧽', hint: 'A once-over' },
    { id: 'standard', label: 'Standard clean', short: 'Standard', emoji: '🧹', hint: 'The usual job' },
    { id: 'deep', label: 'Deep clean', short: 'Deep', emoji: '✨', hint: 'Top to bottom' }
  ];
  const MAX_HISTORY = 200;

  /*
   * Shape of the saved data:
   * rooms: [{ id, name, color, icon, size, log: [{id, at, level, note}] }]
   * tasks: [{ id, groupId, roomId, name, description, frequency: {value, unit},
   *           startDate: 'YYYY-MM-DD', history: [{id, at, level, note}], createdAt }]
   * Tasks sharing a groupId were created together for several rooms ("linked" jobs);
   * each room keeps its own timer and history.
   */
  function defaults() {
    return {
      version: 1,
      settings: { householdName: 'Our Home', theme: 'cream', askLevel: true, defaultLevel: 'standard', look: {}, icons: {}, recentColors: [] },
      rooms: [],
      tasks: [],
      grocery: {},
      notes: {}
    };
  }

  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  const levelId = (l) => (LEVELS.some((x) => x.id === l) ? l : 'standard');
  const clean = (s, max) => String(s == null ? '' : s).trim().slice(0, max);

  function freq(f) {
    const value = Math.max(1, Math.min(999, parseInt(f && f.value, 10) || 1));
    const unit = UNITS.includes(f && f.unit) ? f.unit : 'weeks';
    return { value, unit };
  }

  function entry(e) {
    return { id: e.id || uid(), at: new Date(e.at || Date.now()).toISOString(), level: levelId(e.level), note: clean(e.note, 200) };
  }

  function normalise(d) {
    const base = defaults();
    d = d && typeof d === 'object' ? d : {};
    const rooms = (Array.isArray(d.rooms) ? d.rooms : []).filter((r) => r && r.id).map((r) => ({
      id: String(r.id),
      name: clean(r.name, 40) || 'Room',
      color: HEX.test(r.color) ? r.color : '#a8bf9a',
      icon: clean(r.icon, 8),
      size: SIZES.includes(r.size) ? r.size : 'medium',
      text: cleanText(r.text),
      log: (Array.isArray(r.log) ? r.log : []).map(entry)
    }));
    const roomIds = new Set(rooms.map((r) => r.id));
    const tasks = (Array.isArray(d.tasks) ? d.tasks : []).filter((t) => t && t.id && roomIds.has(String(t.roomId))).map((t) => ({
      id: String(t.id),
      groupId: String(t.groupId || t.id),
      roomId: String(t.roomId),
      name: clean(t.name, 60) || 'Job',
      description: clean(t.description, 300),
      frequency: freq(t.frequency),
      startDate: D.fromInput(t.startDate) ? t.startDate : D.toInput(new Date()),
      history: (Array.isArray(t.history) ? t.history : []).map(entry),
      createdAt: t.createdAt || new Date().toISOString()
    }));
    const settings = Object.assign(base.settings, d.settings || {});
    if (settings.theme === 'blush') settings.theme = 'cream';
    if (settings.theme === 'berry') settings.theme = 'olive';
    const nIn = d.notes && typeof d.notes === 'object' ? d.notes : {};
    const topics = (Array.isArray(nIn.topics) ? nIn.topics : []).filter((t) => t && t.id).map((t) => ({
      id: String(t.id), name: clean(t.name, 60) || 'Topic', color: HEX.test(t.color) ? t.color : '#bcdbef', icon: clean(t.icon, 8),
      size: SIZES.includes(t.size) ? t.size : 'medium', text: cleanText(t.text), description: clean(t.description, 200), checks: t.checks !== false, order: t.order === 'old' ? 'old' : 'new'
    }));
    const topicIds = new Set(topics.map((t) => t.id));
    const notes = {
      topics,
      items: (Array.isArray(nIn.items) ? nIn.items : []).filter((n) => n && n.id && topicIds.has(String(n.topicId))).map((n) => ({
        id: String(n.id), topicId: String(n.topicId), text: clean(n.text, 2000), done: !!n.done, by: clean(n.by, 40),
        at: n.at && !isNaN(Date.parse(n.at)) ? n.at : new Date().toISOString(), doneBy: clean(n.doneBy, 40)
      })).filter((n) => n.text)
    };
    const out = { version: 2, settings, rooms, tasks, grocery: d.grocery && typeof d.grocery === 'object' ? d.grocery : {}, notes };
    hooks.forEach((h) => { out.grocery = h(out.grocery); });
    return out;
  }

  const hooks = [];

  function load() {
    try {
      const raw = root.localStorage && root.localStorage.getItem(KEY);
      if (raw) return normalise(JSON.parse(raw));
    } catch (e) { console.warn('Could not load saved data', e); }
    return normalise(defaults());
  }

  let state = load();
  const listeners = new Set();

  function save() {
    try { root.localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn('Could not save data', e); }
    listeners.forEach((fn) => fn());
  }

  function latest(list) {
    let best = null;
    for (const e of list) if (!best || e.at > best.at) best = e;
    return best;
  }

  const S = {
    LEVELS, UNITS, SIZES, cleanText,
    get state() { return state; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    save,

    /* ---------- queries ---------- */
    getRoom: (id) => state.rooms.find((r) => r.id === id),
    getTask: (id) => state.tasks.find((t) => t.id === id),
    tasksForRoom: (roomId) => state.tasks.filter((t) => t.roomId === roomId),
    linkedTasks: (t) => state.tasks.filter((o) => o.groupId === t.groupId && o.id !== t.id),
    lastCompletion: (t) => latest(t.history),
    nextDue(t) {
      const last = latest(t.history);
      if (last) return D.addInterval(new Date(last.at), t.frequency.value, t.frequency.unit);
      return D.fromInput(t.startDate);
    },
    /** Most recent clean recorded in a room (room-level log or any job done there). */
    lastRoomClean(roomId) {
      const room = S.getRoom(roomId);
      const all = [];
      if (room) room.log.forEach((e) => all.push(Object.assign({ title: 'Room clean' }, e)));
      S.tasksForRoom(roomId).forEach((t) => t.history.forEach((e) => all.push(Object.assign({ title: t.name }, e))));
      return latest(all);
    },
    /** Every history entry, newest first. */
    allEntries() {
      const out = [];
      state.rooms.forEach((r) => r.log.forEach((e) => out.push(Object.assign({ kind: 'room', owner: r.id, roomId: r.id, title: 'Room clean' }, e))));
      state.tasks.forEach((t) => t.history.forEach((e) => out.push(Object.assign({ kind: 'task', owner: t.id, roomId: t.roomId, title: t.name }, e))));
      return out.sort((a, b) => (a.at < b.at ? 1 : -1));
    },

    /* ---------- rooms ---------- */
    addRoom(data) {
      const room = normalise({ rooms: [Object.assign({ id: uid() }, data)] }).rooms[0];
      state.rooms.push(room);
      save();
      return room;
    },
    updateRoom(id, patch) {
      const r = S.getRoom(id);
      if (!r) return;
      if (patch.name != null) r.name = clean(patch.name, 40) || r.name;
      if (HEX.test(patch.color)) r.color = patch.color;
      if (patch.icon != null) r.icon = clean(patch.icon, 8);
      if (SIZES.includes(patch.size)) r.size = patch.size;
      if (patch.text !== undefined) r.text = cleanText(patch.text);
      save();
    },
    deleteRoom(id) {
      state.rooms = state.rooms.filter((r) => r.id !== id);
      state.tasks = state.tasks.filter((t) => t.roomId !== id);
      save();
    },
    /** Move room `fromId` to the position of `toId` (drag & drop reordering). */
    moveRoom(fromId, toId) {
      const from = state.rooms.findIndex((r) => r.id === fromId);
      const to = state.rooms.findIndex((r) => r.id === toId);
      if (from < 0 || to < 0 || from === to) return;
      const [r] = state.rooms.splice(from, 1);
      state.rooms.splice(to, 0, r);
      save();
    },

    /* ---------- jobs ---------- */
    /**
     * Add a job to one or more rooms.
     * assignments: [{ roomId, frequency: {value, unit} }]
     * startDate: 'YYYY-MM-DD' first due date, or justDone: true to start the clock today.
     */
    addJob({ name, description, assignments, startDate, justDone }) {
      const groupId = uid();
      const created = [];
      assignments.forEach((a) => {
        if (!S.getRoom(a.roomId)) return;
        const f = freq(a.frequency);
        const first = justDone ? D.toInput(D.addInterval(new Date(), f.value, f.unit)) : (D.fromInput(startDate) ? startDate : D.toInput(new Date()));
        const t = {
          id: uid(), groupId, roomId: a.roomId,
          name: clean(name, 60) || 'Job', description: clean(description, 300),
          frequency: f, startDate: first, history: [], createdAt: new Date().toISOString()
        };
        state.tasks.push(t);
        created.push(t);
      });
      save();
      return created;
    },
    updateTask(id, patch, opts) {
      const t = S.getTask(id);
      if (!t) return;
      opts = opts || {};
      const linked = S.linkedTasks(t);
      const apply = (x, text, fr) => {
        if (text) {
          if (patch.name != null) x.name = clean(patch.name, 60) || x.name;
          if (patch.description != null) x.description = clean(patch.description, 300);
        }
        if (fr && patch.frequency) x.frequency = freq(patch.frequency);
      };
      apply(t, true, true);
      linked.forEach((x) => apply(x, opts.textToLinked, opts.freqToLinked));
      save();
    },
    deleteTask(id, allLinked) {
      const t = S.getTask(id);
      if (!t) return;
      state.tasks = state.tasks.filter((x) => (allLinked ? x.groupId !== t.groupId : x.id !== id));
      save();
    },

    /* ---------- completions ---------- */
    /** Mark jobs done. Returns an undo token. */
    complete(taskIds, opts, _noSave) {
      opts = opts || {};
      const token = [];
      taskIds.forEach((id) => {
        const t = S.getTask(id);
        if (!t) return;
        const e = entry({ at: opts.at || new Date(), level: opts.level, note: opts.note });
        t.history.push(e);
        if (t.history.length > MAX_HISTORY) t.history.splice(0, t.history.length - MAX_HISTORY);
        token.push({ kind: 'task', owner: id, entry: e.id });
      });
      if (!_noSave) save();
      return token;
    },
    /** Record a whole-room clean, optionally ticking off some of its jobs. */
    logRoomClean(roomId, opts) {
      const r = S.getRoom(roomId);
      if (!r) return [];
      const e = entry({ at: opts.at || new Date(), level: opts.level, note: opts.note });
      r.log.push(e);
      if (r.log.length > MAX_HISTORY) r.log.splice(0, r.log.length - MAX_HISTORY);
      const token = [{ kind: 'room', owner: roomId, entry: e.id }].concat(S.complete(opts.taskIds || [], opts, true));
      save();
      return token;
    },
    removeEntry(kind, owner, entryId, _noSave) {
      const o = kind === 'room' ? S.getRoom(owner) : S.getTask(owner);
      if (!o) return;
      const list = kind === 'room' ? o.log : o.history;
      const i = list.findIndex((e) => e.id === entryId);
      if (i >= 0) list.splice(i, 1);
      if (!_noSave) save();
    },
    undo(token) {
      (token || []).forEach((x) => S.removeEntry(x.kind, x.owner, x.entry, true));
      save();
    },

    /* ---------- settings + data ---------- */
    updateSettings(patch) { Object.assign(state.settings, patch); save(); },
    exportJSON() { return JSON.stringify(state, null, 2); },
    importJSON(text) {
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.rooms) || !Array.isArray(parsed.tasks)) throw new Error('This file is not a Chore Tiles backup.');
      state = normalise(parsed);
      save();
    },
    reset() { state = normalise(defaults()); save(); },
    /** Swap in a whole new data set (used by sync). */
    replaceState(d) { state = normalise(d); save(); },
    /** Other modules (groceries) register a normaliser for their slice of the data. */
    addNormaliser(fn) { hooks.push(fn); state.grocery = fn(state.grocery); },

    /** A sample home matching the original sketch, with histories relative to today. */
    loadSample() {
      const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString(); };
      const h = (n, level) => [{ at: ago(n), level: level || 'standard' }];
      const today = D.toInput(new Date());
      const rooms = [
        { id: 'bedroom', name: 'Bedroom', color: '#f2b2c2', icon: '🛏️', size: 'large', log: [{ at: ago(8), level: 'deep', note: 'Full turnaround' }] },
        { id: 'bathroom', name: 'Bathroom', color: '#b3e2da', icon: '🛁', size: 'wide', log: [] },
        { id: 'kitchen', name: 'Kitchen', color: '#d8cea3', icon: '🍳', size: 'tall', log: [] },
        { id: 'hallway', name: 'Hallway', color: '#a8bf9a', icon: '🚪', size: 'large', log: [] },
        { id: 'living', name: 'Living room', color: '#bcdbef', icon: '🛋️', size: 'wide', log: [] }
      ];
      const T = (roomId, name, description, value, unit, history, groupId) =>
        ({ id: uid(), groupId: groupId || uid(), roomId, name, description, frequency: { value, unit }, startDate: today, history: history || [] });
      const tasks = [
        T('bedroom', 'Change sheets', 'Fresh bedding + pillowcases', 1, 'weeks', h(8)),
        T('bedroom', 'Hoover', 'Under the bed too!', 1, 'weeks', h(3), 'g-hoover'),
        T('bedroom', 'Dust surfaces', 'Bedside tables, dresser, windowsill', 2, 'weeks', h(10, 'quick')),
        T('bedroom', 'Flip mattress', '', 3, 'months', h(40, 'deep')),
        T('bathroom', 'Clean toilet', '', 3, 'days', h(3)),
        T('bathroom', 'Scrub shower', 'Glass, tiles and plughole', 1, 'weeks', h(5)),
        T('bathroom', 'Wash towels', '', 1, 'weeks', h(9)),
        T('bathroom', 'Mop floor', '', 1, 'weeks', h(4), 'g-mop'),
        T('kitchen', 'Wipe counters', '', 1, 'days', h(1, 'quick')),
        T('kitchen', 'Clean fridge', 'Bin anything past its best', 1, 'months', h(20, 'deep')),
        T('kitchen', 'Mop floor', '', 1, 'weeks', h(6), 'g-mop'),
        T('hallway', 'Hoover', '', 1, 'weeks', h(5), 'g-hoover'),
        T('hallway', 'Mop floor', '', 2, 'weeks', h(15), 'g-mop'),
        T('hallway', 'Tidy shoe rack', '', 2, 'weeks', h(2, 'quick')),
        T('living', 'Hoover', 'Sofa cushions too', 3, 'days', h(4), 'g-hoover'),
        T('living', 'Dust', 'TV unit, shelves, skirting', 2, 'weeks', h(6)),
        T('living', 'Plump cushions + fold throws', '', 1, 'days', h(0, 'quick'))
      ];
      state = normalise({ settings: state.settings, rooms, tasks, grocery: state.grocery, notes: state.notes });
      save();
    }
  };

  root.ChoreStore = S;
})(window);
