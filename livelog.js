// Live log, specialist side (simulation only).
// The headset sends JSON messages on LiveKit's reliable data channel, topic "cbl-log", format v1:
//   snapshot : { v:1, type:"snapshot", part, parts, case, logging, elapsed, entries:[Entry] }
//              catch-up for a specialist who joins (or a new case); part 1 clears the list
//   add      : { v:1, type:"add",    logging, elapsed, entries:[Entry] }      new lines, in order
//   update   : { v:1, type:"update", elapsed, entries:[Entry] }               a line changed (e.g. "[recorded by mistake] ...")
//   tick     : { v:1, type:"tick",   logging, elapsed }                       keeps the code timer honest (every 5 s)
//   Entry    : { seq:int>0, t:seconds since case start, clock:"HH:mm:ss", kind:string, text:string }
// One message stays under 12 000 bytes; bigger snapshots are split into parts.
// Works in the browser (window.CblLiveLog) and in Node tests (module.exports).
(function (root) {
  'use strict';
  const TOPIC = 'cbl-log';
  const MAX_BYTES = 12000;
  const STRUCK = '[recorded by mistake]';
  const EPI = /\b(epinephrine|adrenaline|epi)\b/i;

  function isEntry(e) {
    return e && Number.isInteger(e.seq) && e.seq > 0 && typeof e.t === 'number' && e.t >= 0 &&
      typeof e.clock === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(e.clock) &&
      typeof e.kind === 'string' && e.kind.length > 0 && typeof e.text === 'string';
  }

  /** Returns null if the message is valid v1, else a short reason. */
  function validate(m) {
    if (!m || typeof m !== 'object') return 'not an object';
    if (m.v !== 1) return 'unknown version';
    if (typeof m.elapsed !== 'number' || m.elapsed < 0) return 'bad elapsed';
    switch (m.type) {
      case 'snapshot':
        if (!Number.isInteger(m.part) || !Number.isInteger(m.parts) || m.part < 1 || m.part > m.parts) return 'bad part';
        if (typeof m.case !== 'string') return 'bad case';
      // fall through
      case 'add':
        if (typeof m.logging !== 'boolean') return 'bad logging';
      // fall through
      case 'update':
        if (!Array.isArray(m.entries) || !m.entries.every(isEntry)) return 'bad entries';
        return null;
      case 'tick':
        return typeof m.logging === 'boolean' ? null : 'bad logging';
      default:
        return 'unknown type';
    }
  }

  function fmt(sec) {
    if (sec == null || !isFinite(sec)) return '--:--';
    sec = Math.max(0, Math.floor(sec));
    return String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  }

  /** Specialist-side state. now() is injectable for tests (milliseconds). */
  function LiveLog(now) {
    this.now = now || (() => Date.now());
    this.entries = [];          // in order, by seq
    this.caseTitle = null;
    this.logging = false;
    this.ready = false;         // true once a complete snapshot arrived
    this._elapsed = 0; this._at = 0;
    this._pending = null;       // snapshot parts being collected
    this.rejected = 0;
  }

  LiveLog.prototype.apply = function (m) {
    if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { this.rejected++; return false; } }
    if (validate(m)) { this.rejected++; return false; }
    this._elapsed = m.elapsed; this._at = this.now();
    if (typeof m.logging === 'boolean') this.logging = m.logging;
    if (m.type === 'snapshot') {
      if (m.part === 1) this._pending = { parts: m.parts, got: 1, entries: m.entries.slice(), case: m.case };
      else if (this._pending && m.parts === this._pending.parts && m.part === this._pending.got + 1) { this._pending.got++; this._pending.entries.push(...m.entries); }
      else { this._pending = null; this.rejected++; return false; }   // out-of-order part: wait for a fresh snapshot
      if (this._pending.got === this._pending.parts) {
        this.entries = this._pending.entries; this.caseTitle = this._pending.case; this.ready = true; this._pending = null;
      }
      return true;
    }
    if (m.type === 'add') {
      const last = this.entries.length ? this.entries[this.entries.length - 1].seq : 0;
      for (const e of m.entries) if (e.seq > last && !this.entries.some(x => x.seq === e.seq)) this.entries.push(e);
      return true;
    }
    if (m.type === 'update') {
      for (const e of m.entries) { const i = this.entries.findIndex(x => x.seq === e.seq); if (i >= 0) this.entries[i] = e; }
      return true;
    }
    return true;   // tick
  };

  /** Seconds since the code/case started, running on between messages while logging. */
  LiveLog.prototype.elapsed = function () {
    return this._elapsed + (this.logging ? (this.now() - this._at) / 1000 : 0);
  };

  function lastWhere(entries, pred) {
    for (let i = entries.length - 1; i >= 0; i--) { const e = entries[i]; if (!e.text.startsWith(STRUCK) && pred(e)) return e; }
    return null;
  }
  LiveLog.prototype.lastEpi = function () { return lastWhere(this.entries, e => e.kind === 'drug' && EPI.test(e.text) && !/stopped/i.test(e.text)); };
  LiveLog.prototype.lastShock = function () { return lastWhere(this.entries, e => e.kind === 'shock'); };
  /** "mm:ss ago" style pinned values for the header. */
  LiveLog.prototype.pinned = function () {
    const el = this.elapsed(), epi = this.lastEpi(), sh = this.lastShock();
    return {
      code: fmt(el),
      epi: epi ? fmt(el - epi.t) + ' ago' : 'none',
      shock: sh ? fmt(el - sh.t) + ' ago' : 'none',
    };
  };

  const api = { TOPIC, MAX_BYTES, STRUCK, validate, LiveLog, fmt };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.CblLiveLog = api;
})(typeof self !== 'undefined' ? self : this);
