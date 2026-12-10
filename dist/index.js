// @bun
// index.ts
import { Plugin } from "@opencode/plugin";
import { appendFileSync, mkdirSync, renameSync, statSync } from "fs";
import { randomUUID } from "crypto";
import { homedir } from "os";
import * as path from "path";
import { Database } from "bun:sqlite";

// node_modules/croner/dist/croner.js
function h(n, t, e, r, s, i, a, l) {
  return h.fromTZ(h.tp(n, t, e, r, s, i, a), l);
}
h.fromTZISO = (n, t, e) => h.fromTZ(k(n, t), e);
h.fromTZ = function(n, t) {
  let e = new Date(Date.UTC(n.y, n.m - 1, n.d, n.h, n.i, n.s)), r = D(n.tz, e), s = new Date(e.getTime() - r), i = D(n.tz, s);
  if (i - r === 0)
    return s;
  {
    let a = new Date(e.getTime() - i), l = D(n.tz, a);
    if (l - i === 0)
      return a;
    if (!t && l - i > 0)
      return a;
    if (t)
      throw new Error("Invalid date passed to fromTZ()");
    return s;
  }
};
h.toTZ = function(n, t) {
  let e = n.toLocaleString("en-US", { timeZone: t }).replace(/[\u202f]/, " "), r = new Date(e);
  return { y: r.getFullYear(), m: r.getMonth() + 1, d: r.getDate(), h: r.getHours(), i: r.getMinutes(), s: r.getSeconds(), tz: t };
};
h.tp = (n, t, e, r, s, i, a) => ({ y: n, m: t, d: e, h: r, i: s, s: i, tz: a });
function D(n, t = new Date) {
  let e = t.toLocaleString("en-US", { timeZone: n, timeZoneName: "shortOffset" }).split(" ").slice(-1)[0], r = t.toLocaleString("en-US").replace(/[\u202f]/, " ");
  return Date.parse(`${r} GMT`) - Date.parse(`${r} ${e}`);
}
function k(n, t) {
  let e = new Date(Date.parse(n));
  if (isNaN(e))
    throw new Error("minitz: Invalid ISO8601 passed to parser.");
  let r = n.substring(9);
  return n.includes("Z") || r.includes("-") || r.includes("+") ? h.tp(e.getUTCFullYear(), e.getUTCMonth() + 1, e.getUTCDate(), e.getUTCHours(), e.getUTCMinutes(), e.getUTCSeconds(), "Etc/UTC") : h.tp(e.getFullYear(), e.getMonth() + 1, e.getDate(), e.getHours(), e.getMinutes(), e.getSeconds(), t);
}
h.minitz = h;
var b = 32;
var p = 31 | b;
var v = [1, 2, 4, 8, 16];
var d = class {
  pattern;
  timezone;
  second;
  minute;
  hour;
  day;
  month;
  dayOfWeek;
  lastDayOfMonth;
  starDOM;
  starDOW;
  constructor(t, e) {
    this.pattern = t, this.timezone = e, this.second = Array(60).fill(0), this.minute = Array(60).fill(0), this.hour = Array(24).fill(0), this.day = Array(31).fill(0), this.month = Array(12).fill(0), this.dayOfWeek = Array(7).fill(0), this.lastDayOfMonth = false, this.starDOM = false, this.starDOW = false, this.parse();
  }
  parse() {
    if (!(typeof this.pattern == "string" || this.pattern instanceof String))
      throw new TypeError("CronPattern: Pattern has to be of type string.");
    this.pattern.indexOf("@") >= 0 && (this.pattern = this.handleNicknames(this.pattern).trim());
    let t = this.pattern.replace(/\s+/g, " ").split(" ");
    if (t.length < 5 || t.length > 6)
      throw new TypeError("CronPattern: invalid configuration format ('" + this.pattern + "'), exactly five or six space separated parts are required.");
    if (t.length === 5 && t.unshift("0"), t[3].indexOf("L") >= 0 && (t[3] = t[3].replace("L", ""), this.lastDayOfMonth = true), t[3] == "*" && (this.starDOM = true), t[4].length >= 3 && (t[4] = this.replaceAlphaMonths(t[4])), t[5].length >= 3 && (t[5] = this.replaceAlphaDays(t[5])), t[5] == "*" && (this.starDOW = true), this.pattern.indexOf("?") >= 0) {
      let e = new f(new Date, this.timezone).getDate(true);
      t[0] = t[0].replace("?", e.getSeconds().toString()), t[1] = t[1].replace("?", e.getMinutes().toString()), t[2] = t[2].replace("?", e.getHours().toString()), this.starDOM || (t[3] = t[3].replace("?", e.getDate().toString())), t[4] = t[4].replace("?", (e.getMonth() + 1).toString()), this.starDOW || (t[5] = t[5].replace("?", e.getDay().toString()));
    }
    this.throwAtIllegalCharacters(t), this.partToArray("second", t[0], 0, 1), this.partToArray("minute", t[1], 0, 1), this.partToArray("hour", t[2], 0, 1), this.partToArray("day", t[3], -1, 1), this.partToArray("month", t[4], -1, 1), this.partToArray("dayOfWeek", t[5], 0, p), this.dayOfWeek[7] && (this.dayOfWeek[0] = this.dayOfWeek[7]);
  }
  partToArray(t, e, r, s) {
    let i = this[t], a = t === "day" && this.lastDayOfMonth;
    if (e === "" && !a)
      throw new TypeError("CronPattern: configuration entry " + t + " (" + e + ") is empty, check for trailing spaces.");
    if (e === "*")
      return i.fill(s);
    let l = e.split(",");
    if (l.length > 1)
      for (let o = 0;o < l.length; o++)
        this.partToArray(t, l[o], r, s);
    else
      e.indexOf("-") !== -1 && e.indexOf("/") !== -1 ? this.handleRangeWithStepping(e, t, r, s) : e.indexOf("-") !== -1 ? this.handleRange(e, t, r, s) : e.indexOf("/") !== -1 ? this.handleStepping(e, t, r, s) : e !== "" && this.handleNumber(e, t, r, s);
  }
  throwAtIllegalCharacters(t) {
    for (let e = 0;e < t.length; e++)
      if ((e === 5 ? /[^/*0-9,\-#L]+/ : /[^/*0-9,-]+/).test(t[e]))
        throw new TypeError("CronPattern: configuration entry " + e + " (" + t[e] + ") contains illegal characters.");
  }
  handleNumber(t, e, r, s) {
    let i = this.extractNth(t, e), a = parseInt(i[0], 10) + r;
    if (isNaN(a))
      throw new TypeError("CronPattern: " + e + " is not a number: '" + t + "'");
    this.setPart(e, a, i[1] || s);
  }
  setPart(t, e, r) {
    if (!Object.prototype.hasOwnProperty.call(this, t))
      throw new TypeError("CronPattern: Invalid part specified: " + t);
    if (t === "dayOfWeek") {
      if (e === 7 && (e = 0), e < 0 || e > 6)
        throw new RangeError("CronPattern: Invalid value for dayOfWeek: " + e);
      this.setNthWeekdayOfMonth(e, r);
      return;
    }
    if (t === "second" || t === "minute") {
      if (e < 0 || e >= 60)
        throw new RangeError("CronPattern: Invalid value for " + t + ": " + e);
    } else if (t === "hour") {
      if (e < 0 || e >= 24)
        throw new RangeError("CronPattern: Invalid value for " + t + ": " + e);
    } else if (t === "day") {
      if (e < 0 || e >= 31)
        throw new RangeError("CronPattern: Invalid value for " + t + ": " + e);
    } else if (t === "month" && (e < 0 || e >= 12))
      throw new RangeError("CronPattern: Invalid value for " + t + ": " + e);
    this[t][e] = r;
  }
  handleRangeWithStepping(t, e, r, s) {
    let i = this.extractNth(t, e), a = i[0].match(/^(\d+)-(\d+)\/(\d+)$/);
    if (a === null)
      throw new TypeError("CronPattern: Syntax error, illegal range with stepping: '" + t + "'");
    let [, l, o, u] = a, c = parseInt(l, 10) + r, w = parseInt(o, 10) + r, C = parseInt(u, 10);
    if (isNaN(c))
      throw new TypeError("CronPattern: Syntax error, illegal lower range (NaN)");
    if (isNaN(w))
      throw new TypeError("CronPattern: Syntax error, illegal upper range (NaN)");
    if (isNaN(C))
      throw new TypeError("CronPattern: Syntax error, illegal stepping: (NaN)");
    if (C === 0)
      throw new TypeError("CronPattern: Syntax error, illegal stepping: 0");
    if (C > this[e].length)
      throw new TypeError("CronPattern: Syntax error, steps cannot be greater than maximum value of part (" + this[e].length + ")");
    if (c > w)
      throw new TypeError("CronPattern: From value is larger than to value: '" + t + "'");
    for (let T = c;T <= w; T += C)
      this.setPart(e, T, i[1] || s);
  }
  extractNth(t, e) {
    let r = t, s;
    if (r.includes("#")) {
      if (e !== "dayOfWeek")
        throw new Error("CronPattern: nth (#) only allowed in day-of-week field");
      s = r.split("#")[1], r = r.split("#")[0];
    }
    return [r, s];
  }
  handleRange(t, e, r, s) {
    let i = this.extractNth(t, e), a = i[0].split("-");
    if (a.length !== 2)
      throw new TypeError("CronPattern: Syntax error, illegal range: '" + t + "'");
    let l = parseInt(a[0], 10) + r, o = parseInt(a[1], 10) + r;
    if (isNaN(l))
      throw new TypeError("CronPattern: Syntax error, illegal lower range (NaN)");
    if (isNaN(o))
      throw new TypeError("CronPattern: Syntax error, illegal upper range (NaN)");
    if (l > o)
      throw new TypeError("CronPattern: From value is larger than to value: '" + t + "'");
    for (let u = l;u <= o; u++)
      this.setPart(e, u, i[1] || s);
  }
  handleStepping(t, e, r, s) {
    let i = this.extractNth(t, e), a = i[0].split("/");
    if (a.length !== 2)
      throw new TypeError("CronPattern: Syntax error, illegal stepping: '" + t + "'");
    a[0] === "" && (a[0] = "*");
    let l = 0;
    a[0] !== "*" && (l = parseInt(a[0], 10) + r);
    let o = parseInt(a[1], 10);
    if (isNaN(o))
      throw new TypeError("CronPattern: Syntax error, illegal stepping: (NaN)");
    if (o === 0)
      throw new TypeError("CronPattern: Syntax error, illegal stepping: 0");
    if (o > this[e].length)
      throw new TypeError("CronPattern: Syntax error, max steps for part is (" + this[e].length + ")");
    for (let u = l;u < this[e].length; u += o)
      this.setPart(e, u, i[1] || s);
  }
  replaceAlphaDays(t) {
    return t.replace(/-sun/gi, "-7").replace(/sun/gi, "0").replace(/mon/gi, "1").replace(/tue/gi, "2").replace(/wed/gi, "3").replace(/thu/gi, "4").replace(/fri/gi, "5").replace(/sat/gi, "6");
  }
  replaceAlphaMonths(t) {
    return t.replace(/jan/gi, "1").replace(/feb/gi, "2").replace(/mar/gi, "3").replace(/apr/gi, "4").replace(/may/gi, "5").replace(/jun/gi, "6").replace(/jul/gi, "7").replace(/aug/gi, "8").replace(/sep/gi, "9").replace(/oct/gi, "10").replace(/nov/gi, "11").replace(/dec/gi, "12");
  }
  handleNicknames(t) {
    let e = t.trim().toLowerCase();
    return e === "@yearly" || e === "@annually" ? "0 0 1 1 *" : e === "@monthly" ? "0 0 1 * *" : e === "@weekly" ? "0 0 * * 0" : e === "@daily" ? "0 0 * * *" : e === "@hourly" ? "0 * * * *" : t;
  }
  setNthWeekdayOfMonth(t, e) {
    if (typeof e != "number" && e === "L")
      this.dayOfWeek[t] = this.dayOfWeek[t] | b;
    else if (e === p)
      this.dayOfWeek[t] = p;
    else if (e < 6 && e > 0)
      this.dayOfWeek[t] = this.dayOfWeek[t] | v[e - 1];
    else
      throw new TypeError(`CronPattern: nth weekday out of range, should be 1-5 or L. Value: ${e}, Type: ${typeof e}`);
  }
};
var O = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
var m = [["month", "year", 0], ["day", "month", -1], ["hour", "day", 0], ["minute", "hour", 0], ["second", "minute", 0]];
var f = class n {
  tz;
  ms;
  second;
  minute;
  hour;
  day;
  month;
  year;
  constructor(t, e) {
    if (this.tz = e, t && t instanceof Date)
      if (!isNaN(t))
        this.fromDate(t);
      else
        throw new TypeError("CronDate: Invalid date passed to CronDate constructor");
    else if (t === undefined)
      this.fromDate(new Date);
    else if (t && typeof t == "string")
      this.fromString(t);
    else if (t instanceof n)
      this.fromCronDate(t);
    else
      throw new TypeError("CronDate: Invalid type (" + typeof t + ") passed to CronDate constructor");
  }
  isNthWeekdayOfMonth(t, e, r, s) {
    let a = new Date(Date.UTC(t, e, r)).getUTCDay(), l = 0;
    for (let o = 1;o <= r; o++)
      new Date(Date.UTC(t, e, o)).getUTCDay() === a && l++;
    if (s & p && v[l - 1] & s)
      return true;
    if (s & b) {
      let o = new Date(Date.UTC(t, e + 1, 0)).getUTCDate();
      for (let u = r + 1;u <= o; u++)
        if (new Date(Date.UTC(t, e, u)).getUTCDay() === a)
          return false;
      return true;
    }
    return false;
  }
  fromDate(t) {
    if (this.tz !== undefined)
      if (typeof this.tz == "number")
        this.ms = t.getUTCMilliseconds(), this.second = t.getUTCSeconds(), this.minute = t.getUTCMinutes() + this.tz, this.hour = t.getUTCHours(), this.day = t.getUTCDate(), this.month = t.getUTCMonth(), this.year = t.getUTCFullYear(), this.apply();
      else {
        let e = h.toTZ(t, this.tz);
        this.ms = t.getMilliseconds(), this.second = e.s, this.minute = e.i, this.hour = e.h, this.day = e.d, this.month = e.m - 1, this.year = e.y;
      }
    else
      this.ms = t.getMilliseconds(), this.second = t.getSeconds(), this.minute = t.getMinutes(), this.hour = t.getHours(), this.day = t.getDate(), this.month = t.getMonth(), this.year = t.getFullYear();
  }
  fromCronDate(t) {
    this.tz = t.tz, this.year = t.year, this.month = t.month, this.day = t.day, this.hour = t.hour, this.minute = t.minute, this.second = t.second, this.ms = t.ms;
  }
  apply() {
    if (this.month > 11 || this.day > O[this.month] || this.hour > 59 || this.minute > 59 || this.second > 59 || this.hour < 0 || this.minute < 0 || this.second < 0) {
      let t = new Date(Date.UTC(this.year, this.month, this.day, this.hour, this.minute, this.second, this.ms));
      return this.ms = t.getUTCMilliseconds(), this.second = t.getUTCSeconds(), this.minute = t.getUTCMinutes(), this.hour = t.getUTCHours(), this.day = t.getUTCDate(), this.month = t.getUTCMonth(), this.year = t.getUTCFullYear(), true;
    } else
      return false;
  }
  fromString(t) {
    if (typeof this.tz == "number") {
      let e = h.fromTZISO(t);
      this.ms = e.getUTCMilliseconds(), this.second = e.getUTCSeconds(), this.minute = e.getUTCMinutes(), this.hour = e.getUTCHours(), this.day = e.getUTCDate(), this.month = e.getUTCMonth(), this.year = e.getUTCFullYear(), this.apply();
    } else
      return this.fromDate(h.fromTZISO(t, this.tz));
  }
  findNext(t, e, r, s) {
    let i = this[e], a;
    r.lastDayOfMonth && (this.month !== 1 ? a = O[this.month] : a = new Date(Date.UTC(this.year, this.month + 1, 0, 0, 0, 0, 0)).getUTCDate());
    let l = !r.starDOW && e == "day" ? new Date(Date.UTC(this.year, this.month, 1, 0, 0, 0, 0)).getUTCDay() : undefined;
    for (let o = this[e] + s;o < r[e].length; o++) {
      let u = r[e][o];
      if (e === "day" && r.lastDayOfMonth && o - s == a && (u = 1), e === "day" && !r.starDOW) {
        let c = r.dayOfWeek[(l + (o - s - 1)) % 7];
        if (c && c & p)
          c = this.isNthWeekdayOfMonth(this.year, this.month, o - s, c) ? 1 : 0;
        else if (c)
          throw new Error(`CronDate: Invalid value for dayOfWeek encountered. ${c}`);
        t.legacyMode && !r.starDOM ? u = u || c : u = u && c;
      }
      if (u)
        return this[e] = o - s, i !== this[e] ? 2 : 1;
    }
    return 3;
  }
  recurse(t, e, r) {
    let s = this.findNext(e, m[r][0], t, m[r][2]);
    if (s > 1) {
      let i = r + 1;
      for (;i < m.length; )
        this[m[i][0]] = -m[i][2], i++;
      if (s === 3)
        return this[m[r][1]]++, this[m[r][0]] = -m[r][2], this.apply(), this.recurse(t, e, 0);
      if (this.apply())
        return this.recurse(t, e, r - 1);
    }
    return r += 1, r >= m.length ? this : this.year >= 3000 ? null : this.recurse(t, e, r);
  }
  increment(t, e, r) {
    return this.second += e.interval !== undefined && e.interval > 1 && r ? e.interval : 1, this.ms = 0, this.apply(), this.recurse(t, e, 0);
  }
  getDate(t) {
    return t || this.tz === undefined ? new Date(this.year, this.month, this.day, this.hour, this.minute, this.second, this.ms) : typeof this.tz == "number" ? new Date(Date.UTC(this.year, this.month, this.day, this.hour, this.minute - this.tz, this.second, this.ms)) : h.fromTZ(h.tp(this.year, this.month + 1, this.day, this.hour, this.minute, this.second, this.tz), false);
  }
  getTime() {
    return this.getDate(false).getTime();
  }
};
function N(n) {
  if (n === undefined && (n = {}), delete n.name, n.legacyMode = n.legacyMode === undefined ? true : n.legacyMode, n.paused = n.paused === undefined ? false : n.paused, n.maxRuns = n.maxRuns === undefined ? 1 / 0 : n.maxRuns, n.catch = n.catch === undefined ? false : n.catch, n.interval = n.interval === undefined ? 0 : parseInt(n.interval.toString(), 10), n.utcOffset = n.utcOffset === undefined ? undefined : parseInt(n.utcOffset.toString(), 10), n.unref = n.unref === undefined ? false : n.unref, n.startAt && (n.startAt = new f(n.startAt, n.timezone)), n.stopAt && (n.stopAt = new f(n.stopAt, n.timezone)), n.interval !== null) {
    if (isNaN(n.interval))
      throw new Error("CronOptions: Supplied value for interval is not a number");
    if (n.interval < 0)
      throw new Error("CronOptions: Supplied value for interval can not be negative");
  }
  if (n.utcOffset !== undefined) {
    if (isNaN(n.utcOffset))
      throw new Error("CronOptions: Invalid value passed for utcOffset, should be number representing minutes offset from UTC.");
    if (n.utcOffset < -870 || n.utcOffset > 870)
      throw new Error("CronOptions: utcOffset out of bounds.");
    if (n.utcOffset !== undefined && n.timezone)
      throw new Error("CronOptions: Combining 'utcOffset' with 'timezone' is not allowed.");
  }
  if (n.unref !== true && n.unref !== false)
    throw new Error("CronOptions: Unref should be either true, false or undefined(false).");
  return n;
}
function g(n) {
  return Object.prototype.toString.call(n) === "[object Function]" || typeof n == "function" || n instanceof Function;
}
function S(n) {
  return g(n);
}
function P(n) {
  typeof Deno < "u" && typeof Deno.unrefTimer < "u" ? Deno.unrefTimer(n) : n && typeof n.unref < "u" && n.unref();
}
var _ = 30 * 1000;
var y = [];
var R = class {
  name;
  options;
  _states;
  fn;
  constructor(t, e, r) {
    let s, i;
    if (g(e))
      i = e;
    else if (typeof e == "object")
      s = e;
    else if (e !== undefined)
      throw new Error("Cron: Invalid argument passed for optionsIn. Should be one of function, or object (options).");
    if (g(r))
      i = r;
    else if (typeof r == "object")
      s = r;
    else if (r !== undefined)
      throw new Error("Cron: Invalid argument passed for funcIn. Should be one of function, or object (options).");
    if (this.name = s?.name, this.options = N(s), this._states = { kill: false, blocking: false, previousRun: undefined, currentRun: undefined, once: undefined, currentTimeout: undefined, maxRuns: s ? s.maxRuns : undefined, paused: s ? s.paused : false, pattern: new d("* * * * *") }, t && (t instanceof Date || typeof t == "string" && t.indexOf(":") > 0) ? this._states.once = new f(t, this.options.timezone || this.options.utcOffset) : this._states.pattern = new d(t, this.options.timezone), this.name) {
      if (y.find((l) => l.name === this.name))
        throw new Error("Cron: Tried to initialize new named job '" + this.name + "', but name already taken.");
      y.push(this);
    }
    return i !== undefined && S(i) && (this.fn = i, this.schedule()), this;
  }
  nextRun(t) {
    let e = this._next(t);
    return e ? e.getDate(false) : null;
  }
  nextRuns(t, e) {
    this._states.maxRuns !== undefined && t > this._states.maxRuns && (t = this._states.maxRuns);
    let r = [], s = e || this._states.currentRun || undefined;
    for (;t-- && (s = this.nextRun(s)); )
      r.push(s);
    return r;
  }
  getPattern() {
    return this._states.pattern ? this._states.pattern.pattern : undefined;
  }
  isRunning() {
    let t = this.nextRun(this._states.currentRun), e = !this._states.paused, r = this.fn !== undefined, s = !this._states.kill;
    return e && r && s && t !== null;
  }
  isStopped() {
    return this._states.kill;
  }
  isBusy() {
    return this._states.blocking;
  }
  currentRun() {
    return this._states.currentRun ? this._states.currentRun.getDate() : null;
  }
  previousRun() {
    return this._states.previousRun ? this._states.previousRun.getDate() : null;
  }
  msToNext(t) {
    let e = this._next(t);
    return e ? t instanceof f || t instanceof Date ? e.getTime() - t.getTime() : e.getTime() - new f(t).getTime() : null;
  }
  stop() {
    this._states.kill = true, this._states.currentTimeout && clearTimeout(this._states.currentTimeout);
    let t = y.indexOf(this);
    t >= 0 && y.splice(t, 1);
  }
  pause() {
    return this._states.paused = true, !this._states.kill;
  }
  resume() {
    return this._states.paused = false, !this._states.kill;
  }
  schedule(t) {
    if (t && this.fn)
      throw new Error("Cron: It is not allowed to schedule two functions using the same Croner instance.");
    t && (this.fn = t);
    let e = this.msToNext(), r = this.nextRun(this._states.currentRun);
    return e == null || isNaN(e) || r === null ? this : (e > _ && (e = _), this._states.currentTimeout = setTimeout(() => this._checkTrigger(r), e), this._states.currentTimeout && this.options.unref && P(this._states.currentTimeout), this);
  }
  async _trigger(t) {
    if (this._states.blocking = true, this._states.currentRun = new f(undefined, this.options.timezone || this.options.utcOffset), this.options.catch)
      try {
        this.fn !== undefined && await this.fn(this, this.options.context);
      } catch (e) {
        g(this.options.catch) && this.options.catch(e, this);
      }
    else
      this.fn !== undefined && await this.fn(this, this.options.context);
    this._states.previousRun = new f(t, this.options.timezone || this.options.utcOffset), this._states.blocking = false;
  }
  async trigger() {
    await this._trigger();
  }
  runsLeft() {
    return this._states.maxRuns;
  }
  _checkTrigger(t) {
    let e = new Date, r = !this._states.paused && e.getTime() >= t.getTime(), s = this._states.blocking && this.options.protect;
    r && !s ? (this._states.maxRuns !== undefined && this._states.maxRuns--, this._trigger()) : r && s && g(this.options.protect) && setTimeout(() => this.options.protect(this), 0), this.schedule();
  }
  _next(t) {
    let e = !!(t || this._states.currentRun), r = false;
    !t && this.options.startAt && this.options.interval && ([t, e] = this._calculatePreviousRun(t, e), r = !t), t = new f(t, this.options.timezone || this.options.utcOffset), this.options.startAt && t && t.getTime() < this.options.startAt.getTime() && (t = this.options.startAt);
    let s = this._states.once || new f(t, this.options.timezone || this.options.utcOffset);
    return !r && s !== this._states.once && (s = s.increment(this._states.pattern, this.options, e)), this._states.once && this._states.once.getTime() <= t.getTime() || s === null || this._states.maxRuns !== undefined && this._states.maxRuns <= 0 || this._states.kill || this.options.stopAt && s.getTime() >= this.options.stopAt.getTime() ? null : s;
  }
  _calculatePreviousRun(t, e) {
    let r = new f(undefined, this.options.timezone || this.options.utcOffset), s = t;
    if (this.options.startAt.getTime() <= r.getTime()) {
      s = this.options.startAt;
      let i = s.getTime() + this.options.interval * 1000;
      for (;i <= r.getTime(); )
        s = new f(s, this.options.timezone || this.options.utcOffset).increment(this._states.pattern, this.options, true), i = s.getTime() + this.options.interval * 1000;
      e = true;
    }
    return s === null && (s = undefined), [s, e];
  }
};

// index.ts
var dbFile = null;
var db = null;
var activeCronJobs = new Map;
var activeCronSessions = new Map;
var diagnostics = new WeakMap;
function jobSnapshot(agentName) {
  return Array.from(activeCronJobs.get(agentName)?.entries() ?? []).map(([name, job]) => ({
    name,
    running: job.isRunning(),
    busy: job.isBusy(),
    stopped: job.isStopped(),
    nextRun: job.nextRun()?.toISOString() ?? null
  }));
}
function writeCronLog(client, level, message, extra) {
  const details = {
    timestamp: new Date().toISOString(),
    pid: process.pid,
    instanceId: diagnostics.get(client)?.instanceId,
    ...extra
  };
  console[level](`[opencode-cron] ${message}`, details);
  const diagnostic = diagnostics.get(client);
  if (!diagnostic)
    return;
  try {
    let size = 0;
    try {
      size = statSync(diagnostic.logFile).size;
    } catch (error) {
      if (error.code !== "ENOENT")
        throw error;
    }
    if (size >= 5 * 1024 * 1024)
      renameSync(diagnostic.logFile, `${diagnostic.logFile}.1`);
    appendFileSync(diagnostic.logFile, JSON.stringify({ level, event: message, ...details }) + `
`, { mode: 384 });
  } catch (error) {
    console.error("[opencode-cron] diagnostic file write failed", error);
  }
}
function cronLog(client, message, details) {
  writeCronLog(client, "info", message, details);
}
function cronWarn(client, message, details) {
  writeCronLog(client, "warn", message, details);
}
function cronError(client, message, error, details) {
  writeCronLog(client, "error", message, {
    ...details,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined
  });
}
async function getDbFile(_client) {
  if (!dbFile) {
    const configRoot = process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config");
    const configDirectory = path.join(configRoot, "opencode");
    mkdirSync(configDirectory, { recursive: true });
    dbFile = path.join(configDirectory, "cron.db");
  }
  return dbFile;
}
async function getDatabase(client) {
  if (!db) {
    const file = await getDbFile(client);
    db = new Database(file);
    db.exec(`
      CREATE TABLE IF NOT EXISTS cron_jobs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        owner TEXT NOT NULL,
        schedule TEXT NOT NULL,
        timezone TEXT,
        message TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        last_run INTEGER
      )
    `);
    try {
      db.exec(`ALTER TABLE cron_jobs ADD COLUMN timezone TEXT`);
    } catch (e) {}
    db.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_cron_jobs_name_owner ON cron_jobs(name, owner)
    `);
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_jobs_owner ON cron_jobs(owner)
    `);
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_jobs_enabled ON cron_jobs(enabled)
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS cron_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        job_name TEXT NOT NULL,
        executed_at INTEGER NOT NULL,
        success INTEGER NOT NULL DEFAULT 1,
        error_message TEXT,
        FOREIGN KEY (job_name) REFERENCES cron_jobs(name)
      )
    `);
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_history_job_name ON cron_history(job_name)
    `);
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_cron_history_executed_at ON cron_history(executed_at DESC)
    `);
    db.exec(`
      CREATE TABLE IF NOT EXISTS cron_watches (
        scope TEXT NOT NULL,
        owner TEXT NOT NULL,
        session_id TEXT NOT NULL,
        PRIMARY KEY (scope, owner)
      )
    `);
  }
  return db;
}
async function createCronJob(client, agent_name, name, schedule, timezone, message) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    INSERT INTO cron_jobs (name, owner, schedule, timezone, message, enabled, created_at, last_run)
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
  `);
  try {
    stmt.run(name, agent_name, schedule, timezone, message, 1, Date.now());
  } finally {
    stmt.finalize();
  }
}
async function listCronJobs(client, agent_name) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT name, owner as agent_name, schedule, timezone, message, enabled, created_at, last_run
    FROM cron_jobs
    WHERE owner = ?
    ORDER BY name ASC
  `);
  try {
    return stmt.all(agent_name);
  } finally {
    stmt.finalize();
  }
}
async function deleteCronJob(client, agent_name, name) {
  const database = await getDatabase(client);
  const deleteHistoryStmt = database.prepare(`
    DELETE FROM cron_history WHERE job_name = ? AND EXISTS (
      SELECT 1 FROM cron_jobs WHERE name = ? AND owner = ?
    )
  `);
  try {
    deleteHistoryStmt.run(name, name, agent_name);
  } finally {
    deleteHistoryStmt.finalize();
  }
  const stmt = database.prepare(`
    DELETE FROM cron_jobs WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.run(name, agent_name);
    return result.changes > 0;
  } finally {
    stmt.finalize();
  }
}
async function enableCronJob(client, agent_name, name) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    UPDATE cron_jobs SET enabled = 1 WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.run(name, agent_name);
    return result.changes > 0;
  } finally {
    stmt.finalize();
  }
}
async function disableCronJob(client, agent_name, name) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    UPDATE cron_jobs SET enabled = 0 WHERE name = ? AND owner = ?
  `);
  try {
    const result = stmt.run(name, agent_name);
    return result.changes > 0;
  } finally {
    stmt.finalize();
  }
}
async function updateLastRun(client, agent_name, name, timestamp) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    UPDATE cron_jobs SET last_run = ? WHERE name = ? AND owner = ?
  `);
  try {
    stmt.run(timestamp, name, agent_name);
  } finally {
    stmt.finalize();
  }
}
async function addHistoryEntry(client, jobName, executedAt, success, errorMessage = null) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    INSERT INTO cron_history (job_name, executed_at, success, error_message)
    VALUES (?, ?, ?, ?)
  `);
  try {
    stmt.run(jobName, executedAt, success ? 1 : 0, errorMessage);
  } finally {
    stmt.finalize();
  }
}
async function getCronHistory(client, agent_name, name, limit = 10) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT ch.job_name, ch.executed_at, ch.success, ch.error_message
    FROM cron_history ch
    INNER JOIN cron_jobs cj ON ch.job_name = cj.name
    WHERE ch.job_name = ? AND cj.owner = ?
    ORDER BY ch.executed_at DESC
    LIMIT ?
  `);
  try {
    return stmt.all(name, agent_name, limit);
  } finally {
    stmt.finalize();
  }
}
async function getEnabledJobs(client, agent_name) {
  const database = await getDatabase(client);
  const stmt = database.prepare(`
    SELECT name, owner as agent_name, schedule, timezone, message, enabled, created_at, last_run
    FROM cron_jobs
    WHERE enabled = 1 AND owner = ?
    ORDER BY name ASC
  `);
  try {
    return stmt.all(agent_name);
  } finally {
    stmt.finalize();
  }
}
function getNextRunTime(schedule, timezone) {
  try {
    const options = {};
    if (timezone) {
      options.timezone = timezone;
    }
    const job = new R(schedule, options);
    const nextRun = job.nextRun();
    return nextRun?.toISOString() || null;
  } catch (error) {
    return null;
  }
}
function isValidSchedule(schedule) {
  try {
    new R(schedule);
    return true;
  } catch (error) {
    return false;
  }
}
async function startCronWatch(client, agent_name, sessionId) {
  cronLog(client, "start watch requested", { agent_name, sessionId });
  if (activeCronJobs.has(agent_name)) {
    await syncActiveCronJobs(client, agent_name, sessionId);
    return;
  }
  const agentJobs = new Map;
  activeCronJobs.set(agent_name, agentJobs);
  activeCronSessions.set(agent_name, sessionId);
  updateSavedWatchSession(client, agent_name, sessionId);
  const jobs = await getEnabledJobs(client, agent_name);
  for (const job of jobs) {
    try {
      const cronJob = createCronerJob(client, sessionId, job);
      if (cronJob) {
        agentJobs.set(job.name, cronJob);
      }
    } catch (error) {
      cronError(client, "failed to create job while starting watch", error, { agent_name, jobName: job.name });
    }
  }
  cronLog(client, "watch started", { agent_name, dbEnabledJobs: jobs.length, activeJobs: agentJobs.size });
}
async function syncActiveCronJobs(client, agent_name, sessionId) {
  const agentJobs = activeCronJobs.get(agent_name);
  if (!agentJobs) {
    cronLog(client, "sync skipped because watcher is not active", { agent_name, sessionId });
    return;
  }
  const activeSessionId = activeCronSessions.get(agent_name);
  if (activeSessionId && activeSessionId !== sessionId) {
    cronWarn(client, "watch session changed; rebuilding active jobs for new session", {
      agent_name,
      previousSessionId: activeSessionId,
      sessionId,
      activeJobs: agentJobs.size
    });
    for (const [jobName, cronJob] of agentJobs.entries()) {
      cronJob.stop();
      cronLog(client, "stopped job for session rebuild", { agent_name, jobName });
    }
    agentJobs.clear();
  }
  activeCronSessions.set(agent_name, sessionId);
  updateSavedWatchSession(client, agent_name, sessionId);
  const enabledJobs = await getEnabledJobs(client, agent_name);
  const enabledJobNames = new Set(enabledJobs.map((job) => job.name));
  let created = 0;
  let stopped = 0;
  for (const [jobName, cronJob] of agentJobs.entries()) {
    if (!enabledJobNames.has(jobName)) {
      cronJob.stop();
      agentJobs.delete(jobName);
      stopped++;
      cronLog(client, "stopped inactive job during sync", { agent_name, jobName });
    }
  }
  for (const job of enabledJobs) {
    if (agentJobs.has(job.name)) {
      continue;
    }
    const cronJob = createCronerJob(client, sessionId, job);
    if (cronJob) {
      agentJobs.set(job.name, cronJob);
      created++;
    }
  }
  cronLog(client, "watch sync completed", {
    agent_name,
    sessionId,
    dbEnabledJobs: enabledJobs.length,
    activeJobs: agentJobs.size,
    created,
    stopped
  });
}
function stopActiveCronJob(client, agent_name, name) {
  const agentJobs = activeCronJobs.get(agent_name);
  const cronJob = agentJobs?.get(name);
  if (!agentJobs || !cronJob) {
    cronLog(client, "no active job to stop", { agent_name, jobName: name });
    return false;
  }
  cronJob.stop();
  agentJobs.delete(name);
  cronLog(client, "stopped active job", { agent_name, jobName: name, activeJobs: agentJobs.size });
  return true;
}
function createCronerJob(client, sessionId, job) {
  try {
    const options = {
      protect: (cron) => cronWarn(client, "job execution skipped because previous run is busy", {
        agent_name: job.agent_name,
        jobName: job.name,
        sessionId,
        currentRun: cron.currentRun()?.toISOString() ?? null,
        nextRun: cron.nextRun()?.toISOString() ?? null
      }),
      start: true
    };
    if (job.timezone) {
      options.timezone = job.timezone;
    }
    const cronJob = new R(job.schedule, options, async () => {
      await executeCronJob(client, sessionId, job);
    });
    const nextRun = cronJob.nextRun()?.toISOString() || null;
    cronLog(client, "created Croner job", {
      agent_name: job.agent_name,
      jobName: job.name,
      schedule: job.schedule,
      timezone: job.timezone,
      sessionId,
      nextRun
    });
    return cronJob;
  } catch (error) {
    cronError(client, "error creating Croner job", error, { agent_name: job.agent_name, jobName: job.name });
    return null;
  }
}
function stopCronWatch(client, agent_name, reason = "tool request") {
  db?.query("DELETE FROM cron_watches WHERE scope = ? AND owner = ?").run(watchScope(client), agent_name);
  cronLog(client, "stop watch requested", {
    agent_name,
    reason,
    sessionId: activeCronSessions.get(agent_name),
    jobs: jobSnapshot(agent_name)
  });
  const agentJobs = activeCronJobs.get(agent_name);
  if (agentJobs) {
    for (const [jobName, cronJob] of agentJobs.entries()) {
      cronJob.stop();
      cronLog(client, "stopped job while stopping watch", { agent_name, jobName });
    }
    agentJobs.clear();
    activeCronJobs.delete(agent_name);
    activeCronSessions.delete(agent_name);
    cronLog(client, "watch stopped", { agent_name });
  } else {
    cronLog(client, "stop watch requested but watcher was not active", { agent_name });
  }
}
function stopAllCronWatches(client) {
  for (const [agent_name, agentJobs] of activeCronJobs.entries()) {
    for (const [jobName, cronJob] of agentJobs.entries()) {
      cronJob.stop();
      cronLog(client, "stopped job during global shutdown", { agent_name, jobName });
    }
    agentJobs.clear();
  }
  activeCronJobs.clear();
  activeCronSessions.clear();
  cronLog(client, "all watches stopped");
}
function isCronWatchActive(agent_name) {
  return activeCronJobs.has(agent_name);
}
async function executeCronJob(client, sessionId, job) {
  const executedAt = Date.now();
  const runId = randomUUID();
  let phase = "update last run";
  const pendingWarning = setInterval(() => {
    cronWarn(client, "job execution still pending", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId,
      phase,
      elapsedMs: Date.now() - executedAt
    });
  }, 60000);
  pendingWarning.unref();
  diagnostics.get(client)?.timers.add(pendingWarning);
  try {
    cronLog(client, "executing cron job", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      scheduledAt: executedAt,
      runId
    });
    await updateLastRun(client, job.agent_name, job.name, executedAt);
    phase = "session.prompt";
    await injectCronMessage(client, sessionId, job, runId);
    phase = "write success history";
    await addHistoryEntry(client, job.name, executedAt, true);
    cronLog(client, "cron job executed successfully", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId,
      elapsedMs: Date.now() - executedAt
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    cronError(client, "failed to execute cron job", error, {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId,
      phase,
      elapsedMs: Date.now() - executedAt
    });
    try {
      await addHistoryEntry(client, job.name, executedAt, false, errorMessage);
    } catch (historyError) {
      cronError(client, "failed to record execution failure", historyError, { runId, jobName: job.name });
    }
  } finally {
    clearInterval(pendingWarning);
    diagnostics.get(client)?.timers.delete(pendingWarning);
  }
}
async function injectCronMessage(client, sessionId, job, runId) {
  const timestamp = new Date().toISOString();
  const injectedText = `[CRON JOB: ${job.name} - ${timestamp}]
${job.message}`;
  try {
    cronLog(client, "injecting cron message", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId
    });
    await client.session.prompt({
      sessionID: sessionId,
      text: injectedText,
      delivery: "queue",
      resume: true,
      metadata: {
        source: "opencode-cron",
        cronJob: job.name
      }
    });
    cronLog(client, "cron message injected and session resumed", {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId
    });
  } catch (error) {
    cronError(client, "failed to inject cron message", error, {
      agent_name: job.agent_name,
      jobName: job.name,
      sessionId,
      runId
    });
    throw error;
  }
}
function watchScope(client) {
  return JSON.stringify([client.location?.directory ?? process.cwd(), client.location?.workspaceID ?? null]);
}
function updateSavedWatchSession(client, owner, sessionId) {
  db?.query("UPDATE cron_watches SET session_id = ? WHERE scope = ? AND owner = ?").run(sessionId, watchScope(client), owner);
}
var agentNameProperty = {
  type: "string",
  minLength: 1,
  description: "Owner identifier for the cron jobs"
};
var jobNameProperty = {
  type: "string",
  minLength: 1,
  description: "Unique job name within the owner"
};
var agentInput = {
  type: "object",
  properties: { agent_name: agentNameProperty },
  required: ["agent_name"],
  additionalProperties: false
};
var jobInput = {
  type: "object",
  properties: { agent_name: agentNameProperty, name: jobNameProperty },
  required: ["agent_name", "name"],
  additionalProperties: false
};
var toolContent = (content) => ({ content });
var opencode_cron_default = Plugin.define({
  id: "opencode-cron",
  async setup(ctx) {
    const configRoot = process.env.XDG_CONFIG_HOME ?? path.join(homedir(), ".config");
    const logFile = path.join(configRoot, "opencode", "cron-diagnostics.jsonl");
    diagnostics.set(ctx, { instanceId: randomUUID(), logFile, startedAt: Date.now(), timers: new Set });
    try {
      mkdirSync(path.dirname(logFile), { recursive: true });
    } catch (error) {
      console.error("[opencode-cron] diagnostic directory creation failed", error);
    }
    cronLog(ctx, "plugin setup started", { cwd: process.cwd(), logFile, watchRestore: "opt-in" });
    await ctx.tool.transform((editor) => {
      editor.add({
        name: "create_cron_job",
        description: "Create a scheduled cron job with optional IANA timezone support.",
        input: {
          type: "object",
          properties: {
            agent_name: agentNameProperty,
            name: jobNameProperty,
            schedule: {
              type: "string",
              minLength: 1,
              description: "Cron expression, for example */5 * * * *"
            },
            message: { type: "string", minLength: 1, description: "Message to submit when the job fires" },
            timezone: { type: "string", description: "Optional IANA timezone such as America/Los_Angeles" }
          },
          required: ["agent_name", "name", "schedule", "message"],
          additionalProperties: false
        },
        async execute(input, toolCtx) {
          const args = input;
          try {
            if (!isValidSchedule(args.schedule)) {
              return toolContent(`Error: Invalid cron schedule "${args.schedule}".`);
            }
            if (args.timezone) {
              try {
                new R("0 0 * * *", { timezone: args.timezone });
              } catch {
                return toolContent(`Error: Invalid IANA timezone "${args.timezone}".`);
              }
            }
            await createCronJob(ctx, args.agent_name, args.name, args.schedule, args.timezone ?? null, args.message);
            cronLog(ctx, "created cron job in database", {
              agent_name: args.agent_name,
              jobName: args.name,
              schedule: args.schedule,
              timezone: args.timezone ?? null,
              watcherActive: activeCronJobs.has(args.agent_name)
            });
            if (activeCronJobs.has(args.agent_name)) {
              await syncActiveCronJobs(ctx, args.agent_name, toolCtx.sessionID);
            }
            const timezone = args.timezone ? ` (timezone: ${args.timezone})` : "";
            return toolContent(`Cron job "${args.name}" created with schedule "${args.schedule}"${timezone} for agent_name "${args.agent_name}".`);
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (message.includes("UNIQUE constraint failed")) {
              return toolContent(`Error: A job named "${args.name}" already exists for agent_name "${args.agent_name}".`);
            }
            return toolContent(`Error creating cron job: ${message}`);
          }
        }
      });
      editor.add({
        name: "list_cron_jobs",
        description: "List cron jobs for an owner, including schedule, status, and next run.",
        input: agentInput,
        async execute(input) {
          const args = input;
          const jobs = await listCronJobs(ctx, args.agent_name);
          if (jobs.length === 0)
            return toolContent(`No cron jobs found for agent_name "${args.agent_name}".`);
          const list = jobs.map((job) => {
            const status = job.enabled ? "\u2713 enabled" : "\u2717 disabled";
            const lastRun = job.last_run ? new Date(job.last_run).toISOString() : "never";
            const nextRun = job.enabled ? getNextRunTime(job.schedule, job.timezone) ?? "invalid schedule" : "n/a";
            const timezone = job.timezone ? ` [${job.timezone}]` : "";
            return `  - ${job.name}: "${job.schedule}"${timezone} [${status}]
    message: ${job.message}
    last: ${lastRun}
    next: ${nextRun}`;
          }).join(`
`);
          return toolContent(`Cron jobs for agent_name "${args.agent_name}" (${jobs.length}):
${list}`);
        }
      });
      editor.add({
        name: "delete_cron_job",
        description: "Delete a cron job for an owner.",
        input: jobInput,
        async execute(input) {
          const args = input;
          const deleted = await deleteCronJob(ctx, args.agent_name, args.name);
          if (!deleted)
            return toolContent(`Error: No job named "${args.name}" exists for agent_name "${args.agent_name}".`);
          stopActiveCronJob(ctx, args.agent_name, args.name);
          cronLog(ctx, "deleted cron job from database", { agent_name: args.agent_name, jobName: args.name });
          return toolContent(`Cron job "${args.name}" for agent_name "${args.agent_name}" deleted.`);
        }
      });
      editor.add({
        name: "enable_cron_job",
        description: "Enable a disabled cron job for an owner.",
        input: jobInput,
        async execute(input, toolCtx) {
          const args = input;
          const enabled = await enableCronJob(ctx, args.agent_name, args.name);
          if (!enabled)
            return toolContent(`Error: No job named "${args.name}" exists for agent_name "${args.agent_name}".`);
          if (activeCronJobs.has(args.agent_name)) {
            await syncActiveCronJobs(ctx, args.agent_name, toolCtx.sessionID);
          }
          return toolContent(`Cron job "${args.name}" for agent_name "${args.agent_name}" enabled.`);
        }
      });
      editor.add({
        name: "disable_cron_job",
        description: "Disable a cron job for an owner and stop its active schedule.",
        input: jobInput,
        async execute(input) {
          const args = input;
          const disabled = await disableCronJob(ctx, args.agent_name, args.name);
          if (!disabled)
            return toolContent(`Error: No job named "${args.name}" exists for agent_name "${args.agent_name}".`);
          stopActiveCronJob(ctx, args.agent_name, args.name);
          return toolContent(`Cron job "${args.name}" for agent_name "${args.agent_name}" disabled.`);
        }
      });
      editor.add({
        name: "start_watching_cron_jobs",
        description: "Start exact-time scheduling for an owner. Set auto_resume to persist the watch across OpenCode restarts.",
        input: {
          ...agentInput,
          properties: {
            agent_name: agentNameProperty,
            auto_resume: { type: "boolean", description: "Restore this watch and its session after restart. Omit to keep the current setting (initially false)." }
          }
        },
        async execute(input, toolCtx) {
          const args = input;
          const database = await getDatabase(ctx);
          if (args.auto_resume === true) {
            database.query("INSERT OR REPLACE INTO cron_watches (scope, owner, session_id) VALUES (?, ?, ?)").run(watchScope(ctx), args.agent_name, toolCtx.sessionID);
          } else if (args.auto_resume === false) {
            database.query("DELETE FROM cron_watches WHERE scope = ? AND owner = ?").run(watchScope(ctx), args.agent_name);
          }
          await startCronWatch(ctx, args.agent_name, toolCtx.sessionID);
          const jobs = await getEnabledJobs(ctx, args.agent_name);
          const activeCount = activeCronJobs.get(args.agent_name)?.size ?? 0;
          const autoResume = !!database.query("SELECT 1 FROM cron_watches WHERE scope = ? AND owner = ?").get(watchScope(ctx), args.agent_name);
          return toolContent(`Cron scheduler started for agent_name "${args.agent_name}" with ${activeCount} active job(s) from ${jobs.length} enabled job(s). Auto-resume: ${autoResume ? "enabled" : "disabled"}.`);
        }
      });
      editor.add({
        name: "stop_watching_cron_jobs",
        description: "Stop the cron scheduler for an owner.",
        input: agentInput,
        async execute(input) {
          const args = input;
          await getDatabase(ctx);
          stopCronWatch(ctx, args.agent_name);
          return toolContent(`Cron scheduler stopped for agent_name "${args.agent_name}".`);
        }
      });
      editor.add({
        name: "get_cron_history",
        description: "Get recent execution history for an owner's cron job.",
        input: {
          type: "object",
          properties: {
            agent_name: agentNameProperty,
            name: jobNameProperty,
            limit: { type: "integer", minimum: 1, maximum: 100, description: "Number of entries (default 10)" }
          },
          required: ["agent_name", "name"],
          additionalProperties: false
        },
        async execute(input) {
          const args = input;
          const history = await getCronHistory(ctx, args.agent_name, args.name, args.limit ?? 10);
          if (history.length === 0)
            return toolContent(`No execution history found for job "${args.name}" for agent_name "${args.agent_name}".`);
          const list = history.map((entry, index) => {
            const status = entry.success ? "\u2713 success" : "\u2717 failed";
            const error = entry.error_message ? ` - Error: ${entry.error_message}` : "";
            return `  ${index + 1}. ${new Date(entry.executed_at).toISOString()} [${status}]${error}`;
          }).join(`
`);
          return toolContent(`Execution history for "${args.name}" (${history.length} entries):
${list}`);
        }
      });
      editor.add({
        name: "check_cron_jobs_watch_status",
        description: "Check whether a cron scheduler is active for an owner.",
        input: agentInput,
        async execute(input) {
          const args = input;
          cronLog(ctx, "watch status checked", {
            agent_name: args.agent_name,
            active: isCronWatchActive(args.agent_name),
            sessionId: activeCronSessions.get(args.agent_name),
            jobs: jobSnapshot(args.agent_name)
          });
          if (!isCronWatchActive(args.agent_name)) {
            return toolContent(`Cron scheduler is NOT ACTIVE for agent_name "${args.agent_name}".`);
          }
          const jobs = activeCronJobs.get(args.agent_name);
          const sessionId = activeCronSessions.get(args.agent_name) ?? "unknown";
          const names = jobs ? Array.from(jobs.keys()).join(", ") : "";
          return toolContent(`Cron scheduler is ACTIVE for agent_name "${args.agent_name}" in session "${sessionId}" with ${jobs?.size ?? 0} job(s).${names ? ` Active jobs: ${names}` : ""}`);
        }
      });
    });
    const eventController = new AbortController;
    const eventLoop = (async () => {
      try {
        for await (const event of ctx.event.subscribe({ signal: eventController.signal })) {
          if (event.type !== "session.deleted")
            continue;
          for (const [agentName, sessionId] of Array.from(activeCronSessions.entries())) {
            if (sessionId === event.data.sessionID)
              stopCronWatch(ctx, agentName, "session.deleted");
          }
        }
        if (!eventController.signal.aborted)
          cronWarn(ctx, "event subscription ended unexpectedly");
      } catch (error) {
        if (!eventController.signal.aborted)
          cronError(ctx, "event subscription failed", error);
      }
    })();
    const database = await getDatabase(ctx);
    const savedWatches = database.query("SELECT owner, session_id FROM cron_watches WHERE scope = ?").all(watchScope(ctx));
    for (const watch of savedWatches) {
      try {
        await startCronWatch(ctx, watch.owner, watch.session_id);
        cronLog(ctx, "watch restored", { agent_name: watch.owner, sessionId: watch.session_id });
      } catch (error) {
        cronError(ctx, "failed to restore watch", error, { agent_name: watch.owner, sessionId: watch.session_id });
      }
    }
    let lastHeartbeat = Date.now();
    const heartbeat = setInterval(() => {
      const now = Date.now();
      const gapMs = now - lastHeartbeat;
      lastHeartbeat = now;
      writeCronLog(ctx, gapMs > 90000 ? "warn" : "info", "scheduler heartbeat", {
        gapMs,
        uptimeMs: now - diagnostics.get(ctx).startedAt,
        watches: Array.from(activeCronJobs.keys()).map((agent_name) => ({
          agent_name,
          sessionId: activeCronSessions.get(agent_name),
          jobs: jobSnapshot(agent_name)
        }))
      });
    }, 60000);
    heartbeat.unref();
    diagnostics.get(ctx).timers.add(heartbeat);
    cronLog(ctx, "plugin setup completed");
    return async () => {
      cronLog(ctx, "plugin cleanup started", {
        reason: "host invoked cleanup",
        agents: Array.from(activeCronJobs.keys())
      });
      for (const timer of diagnostics.get(ctx)?.timers ?? [])
        clearInterval(timer);
      diagnostics.get(ctx)?.timers.clear();
      eventController.abort();
      await eventLoop;
      stopAllCronWatches(ctx);
      db?.close(true);
      db = null;
      dbFile = null;
      cronLog(ctx, "plugin cleanup completed");
    };
  }
});
export {
  opencode_cron_default as default
};
