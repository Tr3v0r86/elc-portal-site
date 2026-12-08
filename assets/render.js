/* ELC Portal: renders the volatile islands from window.PORTAL (assets/data.js).
   Shared by every page; each renderer runs only if its mount point exists.
   Data is our own static file, so no HTML escaping. */
(function () {
  var P = window.PORTAL;
  if (!P) return;

  // Shared clock + name tables (sprint-2 H5): one Bangkok-today computation,
  // one week-start helper, one set of day/month names. Every renderer below
  // reuses these; nothing recomputes its own.
  var bkkToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date()); // YYYY-MM-DD
  // 0112 / 0127 / 0137: Payal + Sarah finalise the workshops + social mornings
  // programme, and PORTAL.programme (data.js) is the switch that publishes it.
  // This WAS `DETAILS_DUE = '2026-08-14'` right here, which published the programme by
  // itself at Bangkok midnight on the 14th from inside a frozen file. ADR-0013 forbids
  // a parent-facing surface changing on a clock, so the date arithmetic is gone: the
  // switch is thrown by hand in data.js. Missing island = still waiting, so a stripped
  // data.js never publishes an unfinished programme.
  var PROG = P.programme || {};
  var dueLive = !PROG.published;
  var FN_MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var CAL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function escAttr(s) { return String(s).replace(/"/g, '&quot;'); }

  // Event-link seam (plan 2026-07-16, slice 1). Data hrefs are SITE-ROOT-relative
  // ('hopes-and-wishes/'); ROOT is this page's prefix back to the site root, read
  // from the search input's data-root (every page carries one at correct depth,
  // same convention the search widget below already resolves links with).
  // The grammar guard mirrors tools/check-data-hrefs.mjs: bare directory path
  // only: no scheme, no leading slash, no dot-segments. The deploy gate is the
  // real enforcement; this keeps a hand-edit between deploys from rendering a
  // broken or unsafe anchor. Falsy/invalid href = plain text (today's behavior).
  var qRoot = document.getElementById('q');
  var ROOT = (qRoot && qRoot.getAttribute('data-root')) || '';
  var HREF_RE = /^[a-z0-9-]+(\/[a-z0-9-]+)*\/$/;
  function evHref(h) { return (typeof h === 'string' && HREF_RE.test(h)) ? ROOT + h : null; }
  // 0272: a comunita row's home is its OWN card on community/ (id="ev-<date>", 0225), so the
  // calendar grid + agenda land there, same deep link as the week strip and Coming up band.
  // 0277 (Trevor 2026-10-06, Compass 9 Oct): a comunita row that has its OWN page goes there; only
  // a row with no page (or href 'community/') lands on its card. Every surface reads this one rule.
  // Trevor 2026-11-06: a Purple Elephant comunita row's card lives on ITS campus's La Comunita page
  // (purple-elephant/<campus>/activities/), not on City's community/. Same #ev-<date> deep link, so
  // the card the family clicked is the one that opens. An unknown pe value keeps the City home.
  var PE_COMM = { thonglor: 'purple-elephant/downtown/activities/', samakee: 'purple-elephant/samakee/activities/' };
  function commHref(e) {
    if (!e || !e.comunita || !e.date) return null;
    if (evHref(e.href) && e.href !== 'community/') return null;   // own page outranks the card
    return ROOT + (PE_COMM[e.pe] || 'community/') + '#ev-' + e.date;
  }
  // Escape hatch for events that live on the main school site (e.g. summer school):
  // a validated https URL on e.ext, opened in a new tab. evHref stays internal-only
  // (its grammar rejects schemes), so this is the only path to an off-portal link.
  var EXT_RE = /^https:\/\/[a-z0-9.-]+(\/[^\s"'<>]*)?$/i;
  function extUrl(e) { return (e && typeof e.ext === 'string' && EXT_RE.test(e.ext)) ? e.ext : null; }
  // Absolute form for share targets: the LINE fallback embeds the URL verbatim,
  // so a relative path there would be a dead share (plan 1.3).
  function absHref(h) { var r = evHref(h); return r ? new URL(r, location.href).href : null; }

  // Booking window state (plan 1.4). Pure + assertable. Inclusive from..until;
  // rows missing from/until are never booking rows (the legacy regWindows shape).
  function bookingState(w, todayISO) {
    if (!w || !w.from || !w.until) return { show: false };
    if (todayISO < w.from || todayISO > w.until) return { show: false };
    var days = Math.round((new Date(w.until + 'T00:00:00Z') - new Date(todayISO + 'T00:00:00Z')) / 86400000);
    return { show: true, days: days, closes: days === 0 ? 'Closes today' : days === 1 ? 'Closes tomorrow' : days + ' days left' };
  }
  // Sunday (UTC midnight) of the week containing the given ISO date. Weeks start on
  // Sunday portal-wide (relay #16, Trevor 2026-07-27): a family checking on Sunday
  // sees the week ahead, not the week that just ended. The month grid and the print
  // sheet share the convention.
  function weekStart(iso) {
    var d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d;
  }
  // ISO date + n days (UTC-midnight anchored). The one add-days idiom (0050 sweep;
  // was coined three times: here, the Coming-up window, the coffee slides due date).
  function isoPlusDays(iso, n) {
    var d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }
  // Agenda bucket (P4 pass A): 0 = on this calendar month (today onward), 1 = later
  // this term. The calendar agenda defaults to the month, not the week (Trevor 2026-07-19).
  function monthEndISO(todayISO) {
    var t = new Date(todayISO + 'T00:00:00Z');
    return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  }
  function agendaBucket(dateISO, todayISO) {
    return dateISO <= monthEndISO(todayISO) ? 0 : 1;
  }
  // Fridge-print "term" end: the next key date titled like a term close (else 120
  // days out). evs must be sorted ascending. Pure + assertable.
  function termEnd(evs, todayISO) {
    var re = /Last day of Term|Last day of the school year|Holiday: Christmas/;
    for (var i = 0; i < evs.length; i++) {
      if (evs[i].date >= todayISO && re.test(evs[i].title)) return evs[i].date;
    }
    return isoPlusDays(todayISO, 120);
  }
  // type:'gold' = key date / milestone; drives the key-dates .ics feed (issue 0032 F3).
  function goldOnly(evs) { return evs.filter(function (e) { return e.type === 'gold'; }); }

  /* "No school for children" (Trevor 2026-08-06). The Parents/Children legend came off the home
     strip, so a holiday must say what it means in words rather than lean on a dot shape.

     Two rows in the sheet prove a blanket `aud === 'holiday'` rule wrong, so it is guarded:
       - 2027-05-20 "Visakha Bucha Day : normal school day" carries aud:holiday but children ARE
         in school. The blanket rule printed "No school for children" directly under a title
         saying the opposite.
       - 2026-10-23 King Chulalongkorn already says it in its own sub, which read it twice.
     The sheet is Sarah's and the agent does not edit it, so the guard lives here. If a future row
     says "normal school day" in its sub, it is not a day off however it is tagged. */
  function noSchoolNote(e) {
    if (!e || e.aud !== 'holiday') return false;
    var sub = String(e.sub || '');
    if (/normal school day/i.test(sub)) return false;   // tagged holiday, children still in
    if (/no school/i.test(sub)) return false;           // the row already says it
    return true;
  }
  /* Thai public holidays carry a reference link (Trevor, relay #68, issue 0142):
     "Can all Thailand official holidays have an outward link... Ideal if the link can go to the
     heading of each holiday but not vital, just linking to the page is enough." The page returns
     403 to any automated fetch, so its per-holiday anchors could not be confirmed and the second
     option is the one taken: one URL, no guessed fragments.

     This is a property of a CLASS of row, not data about one event, which is why it lives here
     rather than as an `ext` value typed into twenty-odd cells across three sheet tabs: if the URL
     ever moves it is one line, and Sarah never has to know the convention exists.

     The deny list runs FIRST and is the important half. Half the rows tagged `aud: holiday` are
     ELC's own closures (professional development days, mid-term breaks, the Christmas break, the
     International Schools Holiday), and sending a family to a page of Thai national holidays to
     read about an ELC staff day would be a straightforwardly wrong link. A row that already has a
     real destination keeps it: this never overrides an href or an ext. */
  var THAI_HOLIDAY_URL = 'https://www.thaiembassy.com/thailand/thai-holidays';
  var NOT_THAI_HOLIDAY = /professional development|international schools|mid-term|christmas|summer holiday|office (and accounting )?open|school holiday/i;
  var THAI_HOLIDAY = /chakri|chulalongkorn|coronation|songkran|thai new year|makha bucha|visakha bucha|asa(rn|l)ha|khao phansa|queen|king|national day|labour day|constitution day/i;
  function thaiHolidayUrl(e) {
    if (!e || e.aud !== 'holiday') return null;
    if (e.href || e.ext) return null;                 // a real destination always outranks a reference
    var t = String(e.title || '');
    if (NOT_THAI_HOLIDAY.test(t)) return null;        // ELC's own closure, not Thailand's
    return THAI_HOLIDAY.test(t) ? THAI_HOLIDAY_URL : null;
  }
  /* What to call an outward link, so no surface claims the wrong destination. Every external link
     on the site used to be the school's own site, and the copy said so in three places; the Thai
     holiday reference is the first that is not. */
  function isElcUrl(url) { return /(^|\/\/|\.)elc\.ac\.th/.test(String(url || '')); }
  // 0222 A (Trevor yes 2026-10-30): a Jotform is the third outward destination, the sign-up form.
  function isFormUrl(url) { return /^https:\/\/form\.jotform\.com\//i.test(String(url || '')); }
  function extSiteLabel(url) { return isElcUrl(url) ? 'the school site' : (isFormUrl(url) ? 'the registration page' : 'Thai public holidays'); }

  /* Where a week-strip entry goes (issue 0131, Trevor relay #51). The strip was built for the
     City home, where an event with no page of its own can honestly fall back to /calendar/.
     0123 reused the strip on the Purple Elephant pages, and there that fallback walks a family
     to the OTHER campus's calendar: Trevor tapped a Thong Lor holiday and landed on City.
     On a campus mount the fallback is dropped, so the row renders as plain text exactly as the
     grid popover and the agenda on the same page already do. Returns null for "not a link". */
  function dayEvHref(own, ext, isCampus, root, homeonly) {
    return own || ext || ((isCampus || homeonly) ? null : (root + 'calendar/'));   // 0288: a homeonly row is not on calendar/
  }
  // La Comunità split (issue 0071): comunita:true rows live on community/ and stay off
  // every CORE calendar surface. This is THE filter point: the week strip, the coming-up
  // band, the calendar month grid and the calendar agenda (City and PE alike) all read
  // their rows through it. The community/ renderers below select exactly these rows;
  // the print sheet already drops them via cat (0066); search is page-based, unaffected.
  function coreRows(evs) { return (evs || []).filter(function (e) { return !e.comunita; }); }
  /* 0255 (Trevor 2026-09-15, "scope comunita cards by campus"): comunita is scoped by CAMPUS,
     and these two helpers are the only places that decide it.

     The 0071 split sends a comunita row off the core calendar and onto community/. That page
     is a City page: there is no PE equivalent, and none is planned. So the split has a
     destination on City and no destination on a Purple Elephant campus, and applying it to a
     PE mount deletes the row from every surface that campus's families actually read.

     What went wrong before this: a PE comunita row was stripped from its OWN campus calendar
     by coreRows AND concatenated into the CITY home's coming-up band, so the one audience that
     wanted it could not find it and the one audience that did not want it got a card. Building
     Bridges is the worked example (issue 0253); it was fixed by reclassifying the row, which
     only ever moved the symptom.

     calSurfaceRows: the calendar grid + agenda source. Every campus keeps its own comunita
     rows (0272, Trevor 2026-09-23: "show community on the calendar as well"); City rows still
     link to community/, which stays their RSVP home.
     comingUpRows: the City home band. City core rows plus CITY comunita rows. PE rows of any
     kind never belong here - the band renders on site/index.html only, which is the City home.

     homeonly (issue 0288; Trevor 2026-11-30, explicit yes in the exchange): a row on the home
     week strip + coming-up band ONLY. calSurfaceRows drops it (agenda + month grid); comingUpRows
     and the week strip keep it by not filtering. */
  function calSurfaceRows(P, pe) {
    return (pe ? (P.peEvents || []).filter(function (e) { return e.pe === pe; })
               : (P.calendarEvents || [])).filter(function (e) { return !e.homeonly; });
  }
  function comingUpRows(P) {
    return coreRows(P.calendarEvents)
      .concat((P.calendarEvents || []).filter(function (e) { return e.comunita; }));
  }
  // 0114: index rows by EVERY day they cover, not just the first. A multi-day row
  // (`until` = inclusive last day, same contract toICS reads) lands on each day key,
  // matching the print sheet's ycDayMap expansion. Guard until >= date so a
  // malformed row cannot spin the loop.
  // Trevor 2026-10-20: a multi-day event (FotA, book fair, trips) runs on school days,
  // so its Sat/Sun are not painted. Holiday ranges (Christmas, Songkran) keep them.
  // The start day always paints, so a Saturday open house still shows.
  function skipsDay(e, cur) {
    var dow = cur.getUTCDay();
    return e.cat !== 'holiday' && (dow === 0 || dow === 6) && cur.toISOString().slice(0, 10) !== e.date;
  }
  function expandByDate(rows) {
    var by = {};
    (rows || []).forEach(function (e) {
      if (!e.date) return;
      var cur = new Date(e.date + 'T00:00:00Z');
      var end = (e.until && e.until >= e.date) ? new Date(e.until + 'T00:00:00Z') : new Date(cur);
      for (; cur <= end; cur.setUTCDate(cur.getUTCDate() + 1)) {
        if (skipsDay(e, cur)) continue;
        var k = cur.toISOString().slice(0, 10);
        (by[k] = by[k] || []).push(e);
      }
    });
    return by;
  }
  function fmtDMY(iso) {
    var d = new Date(iso + 'T00:00:00Z');
    return d.getUTCDate() + ' ' + FN_MONS[d.getUTCMonth()] + ' ' + d.getUTCFullYear();
  }
  function fmtReviewed(ym) {                                    // 'YYYY-MM' -> 'Reviewed May 2026'
    var p = String(ym).split('-');
    return 'Reviewed ' + (FN_MONS[parseInt(p[1], 10) - 1] || '') + ' ' + p[0];
  }
  // Draft-chip membership (sprint 3 D5). Pure + assertable.
  function isDraftPage(key, list) { return !!key && !!list && list.indexOf(key) > -1; }
  // Icon cell (0050 sweep, per the Claude Design realignment NOTE): generated doc
  // rows use the same Lucide sprite as the static pages where a glyph fits; kinds
  // with no honest glyph (HRS, AIR, ALERT, '...') stay as quiet mono text, which
  // the .doc-list .ic treatment styles anyway. CAL/LINK ride i-go (nav rows).
  var IC_SYM = { PDF: 'i-pdf', LINK: 'i-go', OK: 'i-do', NOTE: 'i-note', DSL: 'i-who', CAL: 'i-go' };
  function ic(kind) {
    return IC_SYM[kind]
      ? '<span class="ic icx"><svg class="ig" aria-hidden="true"><use href="' + ROOT + 'assets/img/icons.svg#' + IC_SYM[kind] + '"/></svg></span>'
      : '<span class="ic">' + kind + '</span>';
  }
  console.assert(ic('PDF').indexOf('#i-pdf') > -1 && ic('HRS').indexOf('>HRS<') > -1, 'ic: sprite when mapped, text otherwise');
  // Shared strip (sprint 3 D3): a doc-list of {nm, sub} rows under one mono icon.
  // Used by the office-hours strip and the air tile.
  function stripRows(items, iconText) {
    return '<div class="doc-list">' + items.map(function (it) {
      return '<div class="doc-row">' + ic(iconText) +
        '<div class="meta"><div class="nm">' + it.nm + '</div>' +
        (it.sub ? '<div class="sub">' + it.sub + '</div>' : '') + '</div></div>';
    }).join('') + '</div>';
  }

  // Per-event add-to-calendar (.ics), issue 0027. All-day VEVENT: events are
  // date-only, so no time and no Bangkok-offset bug. RFC 5545 escaping on
  // SUMMARY is mandatory (titles contain commas).
  function icsEsc(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  }
  function icsDates(ev) {
    var dt = ev.date.replace(/-/g, '');                              // YYYYMMDD
    // Multi-day events (P4 pass A): ev.until is the inclusive last day; DTEND is
    // exclusive so it is until+1. Single-day events end the day after the start.
    var endBase = (ev.until && ev.until >= ev.date) ? ev.until : ev.date;
    var end = new Date(endBase + 'T00:00:00Z'); end.setUTCDate(end.getUTCDate() + 1);
    return { start: dt, end: end.toISOString().slice(0, 10).replace(/-/g, '') };
  }
  // Absolute URL of an event's own page (else the calendar page): carries the portal's
  // single-source promise into every calendar export (P4 pass A). evHref returns a
  // site-root-relative path; absolutise it against this page.
  function eventUrl(href) {
    var rel = evHref(href);
    return new URL(rel || (ROOT + 'calendar/'), location.href).href;
  }
  // Clock times on an exported event (issue 0256). Mirrors feedVevent() in
  // tools/build-api.mjs so the parser stays identical on both sides. Since 2026-12-08
  // (issue 0299) no family-facing caller passes a time (see addBtns): buttons export
  // all-day and only the staff feed is timed. The capability stays so reversing is one line.
  // A row goes timed only when `time` parses to BOTH a start and an end (Trevor,
  // 2026-09-16); a single time ("12 pm" on the last-day-of-term rows) is a hometime, not
  // a start, and stays all-day, as does any multi-day row.
  var TIME_RE = /^\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*$/i;
  function icsHhmm(part, fallbackMeridiem) {
    var m = TIME_RE.exec(part);
    if (!m) return null;
    var mer = (m[3] || fallbackMeridiem || '').toLowerCase();
    if (!mer) return null;
    var h = Number(m[1]), min = Number(m[2] || 0);
    if (h < 1 || h > 12 || min > 59) return null;
    if (h === 12) h = 0;
    if (mer === 'pm') h += 12;
    return h * 60 + min;
  }
  function icsTimeRange(str) {
    if (typeof str !== 'string') return null;
    var parts = str.split(/\bto\b/i);
    if (parts.length !== 2) return null;
    var endMer = (/(am|pm)/i.exec(parts[1]) || [])[1];
    var start = icsHhmm(parts[0], endMer), end = icsHhmm(parts[1], null);
    if (start == null || end == null) return null;
    if (start >= end && !/(am|pm)/i.test(parts[0])) start = (start + 720) % 1440;
    if (start >= end) return null;
    return { start: start, end: end };
  }
  // Asia/Bangkok is UTC+7 with no DST, so a plain UTC stamp needs no VTIMEZONE block.
  function icsStamp(dateStr, minutesLocal) {
    var t = new Date(dateStr + 'T00:00:00Z');
    t.setUTCMinutes(t.getUTCMinutes() + minutesLocal - 420);
    function p(n) { return String(n).length < 2 ? '0' + n : String(n); }
    return String(t.getUTCFullYear()) + p(t.getUTCMonth() + 1) + p(t.getUTCDate()) + 'T' +
      p(t.getUTCHours()) + p(t.getUTCMinutes()) + '00Z';
  }
  // null when the event should stay all-day; {start, end} UTC stamps otherwise.
  function icsTimes(ev) {
    if (ev.until && ev.until > ev.date) return null;
    var r = icsTimeRange(ev.time);
    return r ? { start: icsStamp(ev.date, r.start), end: icsStamp(ev.date, r.end) } : null;
  }
  function icsVevent(ev) {
    var d = icsDates(ev);
    var summary = icsEsc(ev.title + (ev.sub ? ', ' + ev.sub : ''));
    var url = eventUrl(ev.href);
    var slug = ev.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    // ponytail: no RFC-5545 75-octet line folding; every current SUMMARY is under
    // the limit. Add a fold here if a longer event title ever lands.
    var t = icsTimes(ev);
    var when = t ? ['DTSTART:' + t.start, 'DTEND:' + t.end]
                 : ['DTSTART;VALUE=DATE:' + d.start, 'DTEND;VALUE=DATE:' + d.end];
    var where = ev.venue ? ['LOCATION:' + icsEsc(ev.venue)] : [];
    return ['BEGIN:VEVENT', 'UID:' + d.start + '-' + slug + '@portal.elc.ac.th', 'DTSTAMP:' + d.start + 'T000000Z']
      .concat(when, ['SUMMARY:' + summary], where,
              ['URL:' + url, 'DESCRIPTION:' + icsEsc('Details: ' + url), 'END:VEVENT']);
  }
  function icsWrap(lines) {
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ELC Portal//Calendar//EN', 'CALSCALE:GREGORIAN']
      .concat(lines, ['END:VCALENDAR']).join('\r\n');
  }
  function toICS(ev) { return icsWrap(icsVevent(ev)); }
  function toICSAll(evs) {
    return icsWrap(evs.reduce(function (acc, ev) { return acc.concat(icsVevent(ev)); }, []));
  }
  function icsFilename(ev) {
    var clean = ev.title.replace(/[\/\\:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
    return 'ELC - ' + clean + ' - ' + fmtDMY(ev.date) + '.ics';
  }
  function icsDownload(text, filename) {
    var blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 0);
  }
  function gcalUrl(ev) {
    var d = icsDates(ev), t = icsTimes(ev);
    // Google's TEMPLATE link takes the same two shapes as the .ics: YYYYMMDD/YYYYMMDD for an
    // all-day span, YYYYMMDDTHHMMSSZ/... for a timed one (issue 0256).
    var dates = t ? (t.start + '/' + t.end) : (d.start + '/' + d.end);
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' +
      encodeURIComponent(ev.title + (ev.sub ? ', ' + ev.sub : '')) + '&dates=' + dates +
      (ev.venue ? '&location=' + encodeURIComponent(ev.venue) : '') +
      '&details=' + encodeURIComponent('Details: ' + eventUrl(ev.href));
  }

  // Platform add buttons (issue 0032): Google opens a pre-filled event in a new
  // tab (no file), Apple downloads a named .ics. Monochrome marks, tokens-coloured;
  // Claude Design may restyle (rule 7). Shared by the calendar agenda + windows strips.
  var G_MARK = '<svg viewBox="0 0 488 512" aria-hidden="true"><path fill="currentColor" d="M488 261.8C488 403.3 391.1 504 248 504 110.8 504 0 393.2 0 256S110.8 8 248 8c66.8 0 123 24.5 166.3 64.9l-67.5 64.9C258.5 52.6 94.3 116.6 94.3 256c0 86.5 69.1 156.6 153.7 156.6 98.2 0 135-70.4 140.8-106.9H248v-85.3h236.1c2.3 12.7 3.9 24.9 3.9 41.4z"/></svg>';
  var A_MARK = '<svg viewBox="0 0 384 512" aria-hidden="true"><path fill="currentColor" d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>';
  function addBtns(date, title, sub, href, until, time, venue) {
    // Family-facing exports stay all-day (Trevor 2026-12-08): times reach families by email
    // from the event owner; the SSOT `time` is staff-only and rides the .ics feed instead.
    time = null;
    var ev = { date: date, title: title, sub: sub || '', href: href || null, until: until || null,
               time: time || null, venue: venue || null };
    return '<span class="cal-add">' +
      '<a class="add-btn" target="_blank" rel="noopener" href="' + gcalUrl(ev) + '"' +
      ' title="Add to Google Calendar" aria-label="Add ' + escAttr(title) + ' to Google Calendar">' + G_MARK + '</a>' +
      '<button type="button" class="add-btn ics-btn" data-date="' + date + '" data-title="' + escAttr(title) + '" data-sub="' + escAttr(sub || '') +
      '" data-href="' + escAttr(href || '') + '" data-until="' + escAttr(until || '') +
      '" data-time="' + escAttr(time || '') + '" data-venue="' + escAttr(venue || '') + '"' +
      ' title="Add to Apple Calendar (.ics file)" aria-label="Add ' + escAttr(title) + ' to Apple Calendar">' + A_MARK + '</button></span>';
  }
  // Share mark (issue 0032 F10): native share where available, LINE fallback.
  var S_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 12v8h16v-8M12 3v13M8 7l4-4 4 4"/></svg>';
  function shareBtn(url, title) {
    return '<button type="button" class="add-btn share-btn" data-url="' + escAttr(url) + '" data-title="' + escAttr(title) + '"' +
      ' title="Share" aria-label="Share ' + escAttr(title) + '">' + S_MARK + '</button>';
  }
  // Add/share cluster (0055): on a phone the three squares (Google, Apple, share) are
  // one control that taps open to reveal them; desktop shows all three inline (toggle
  // hidden). CC wires the toggle + a first-pass look; CD refines the expanded control
  // (rule 7). The inner addBtns()/shareBtn() wiring + .ics filenames are unchanged.
  var PLUS_MARK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 5v14M5 12h14"/></svg>';
  function calActions(date, title, sub, href, until, shareTarget, time, venue) {
    return '<span class="cal-actions">' +
      '<button type="button" class="cal-actions-toggle" aria-expanded="false" aria-label="Add or share ' + escAttr(title) + '">' +
      PLUS_MARK + '<span class="lbl">Add / share</span></button>' +
      '<span class="cal-actions-menu">' + addBtns(date, title, sub, href, until, time, venue) + shareBtn(shareTarget, title) + '</span></span>';
  }
  // Self-check (silent on pass): comma escaping, all-day start/end, multi-event, filename.
  console.assert(toICS({ date: '2026-08-03', title: 'Fest, Session 2', sub: 'to 7 Aug' }).indexOf('SUMMARY:Fest\\, Session 2\\, to 7 Aug') > -1, 'toICS: comma escape');
  console.assert(toICS({ date: '2026-08-03', title: 'x', sub: '' }).indexOf('DTSTART;VALUE=DATE:20260803') > -1, 'toICS: all-day start');
  console.assert(toICS({ date: '2026-08-03', title: 'x', sub: '' }).indexOf('DTEND;VALUE=DATE:20260804') > -1, 'toICS: all-day end');
  console.assert(toICS({ date: '2026-08-03', title: 'x', sub: '', until: '2026-08-07' }).indexOf('DTEND;VALUE=DATE:20260808') > -1, 'toICS: multi-day DTEND is until+1');
  console.assert(toICS({ date: '2026-08-03', title: 'x', sub: '' }).indexOf('URL:') > -1 && toICS({ date: '2026-08-03', title: 'x', sub: '' }).indexOf('DESCRIPTION:Details: ') > -1, 'toICS: carries event URL + description');
  console.assert(toICSAll([{ date: '2026-08-03', title: 'a', sub: '' }, { date: '2026-08-04', title: 'b', sub: '' }]).split('BEGIN:VEVENT').length === 3, 'toICSAll: two events, one calendar');
  // Clock times (0256): these mirror the planted-row asserts in tools/build-api.mjs, so the
  // parser kept here (unused by family buttons since 2026-12-08, 0299) cannot drift from the feed's.
  console.assert(toICS({ date: '2026-09-24', title: 'Open Evening', sub: '', time: '5:45 to 7:30 pm' }).indexOf('DTSTART:20260924T104500Z') > -1, 'toICS: timed start (17:45 Bangkok)');
  console.assert(toICS({ date: '2026-09-24', title: 'Open Evening', sub: '', time: '5:45 to 7:30 pm' }).indexOf('DTEND:20260924T123000Z') > -1, 'toICS: timed end');
  console.assert(toICS({ date: '2026-08-17', title: 'x', sub: '', time: '8:30 to 9:30 am' }).indexOf('DTSTART:20260817T013000Z') > -1, 'toICS: end meridiem inherited backwards');
  console.assert(toICS({ date: '2027-03-13', title: 'x', sub: '', time: '8:15 am to 12 pm' }).indexOf('DTEND:20270313T050000Z') > -1, 'toICS: 12 pm is noon');
  console.assert(toICS({ date: '2026-08-21', title: 'x', sub: '', time: '11 to 1 pm' }).indexOf('DTSTART:20260821T040000Z') > -1, 'toICS: a backwards inherited meridiem flips');
  console.assert(toICS({ date: '2026-12-18', title: 'x', sub: '', time: '12 pm' }).indexOf('DTSTART;VALUE=DATE:20261218') > -1, 'toICS: a single time is a hometime, the row stays all-day');
  console.assert(toICS({ date: '2026-08-03', title: 'x', sub: '', until: '2026-08-07', time: '9 to 10 am' }).indexOf('DTSTART;VALUE=DATE:20260803') > -1, 'toICS: a multi-day row stays all-day even with a time');
  console.assert(toICS({ date: '2026-08-17', title: 'x', sub: '', venue: 'Welcome Room, Lagora' }).indexOf('LOCATION:Welcome Room\\, Lagora') > -1, 'toICS: venue becomes an escaped LOCATION');
  console.assert(toICS({ date: '2026-08-17', title: 'x', sub: '' }).indexOf('LOCATION:') === -1, 'toICS: no venue, no LOCATION line');
  console.assert(gcalUrl({ date: '2026-09-24', title: 'x', sub: '', time: '5:45 to 7:30 pm' }).indexOf('dates=20260924T104500Z/20260924T123000Z') > -1, 'gcalUrl: timed span');
  console.assert(gcalUrl({ date: '2026-08-03', title: 'x', sub: '' }).indexOf('dates=20260803/20260804') > -1, 'gcalUrl: all-day span unchanged');
  console.assert(gcalUrl({ date: '2026-08-17', title: 'x', sub: '', venue: 'The Atrium' }).indexOf('location=The%20Atrium') > -1, 'gcalUrl: venue rides along');
  console.assert(addBtns('2026-09-24', 'Open Evening', '', null, null, '5:45 to 7:30 pm', 'The Atrium').indexOf('data-time=""') > -1, 'addBtns: time does NOT reach the .ics button (staff-only, 2026-12-08)');
  console.assert(addBtns('2026-09-24', 'Open Evening', '', null, null, '5:45 to 7:30 pm', 'The Atrium').indexOf('dates=20260924/20260925') > -1, 'addBtns: gcal link stays all-day despite a row time');
  console.assert(icsFilename({ date: '2026-08-14', title: 'New Family Orientation' }) === 'ELC - New Family Orientation - 14 Aug 2026.ics', 'icsFilename: readable name');
  console.assert(weekStart('2026-10-08').toISOString().slice(0, 10) === '2026-10-04' && weekStart('2026-10-10').toISOString().slice(0, 10) === '2026-10-04' && weekStart('2026-10-11').toISOString().slice(0, 10) === '2026-10-11', 'weekStart: Sunday for a Thursday/Saturday + a Sunday is its own start');
  console.assert(monthEndISO('2026-10-02') === '2026-10-31' && monthEndISO('2027-02-15') === '2027-02-28', 'monthEndISO: last day of month');
  console.assert(agendaBucket('2026-10-20', '2026-10-02') === 0 && agendaBucket('2026-11-01', '2026-10-02') === 1 && agendaBucket('2026-10-31', '2026-10-02') === 0, 'agendaBucket: this-month vs later, month-end inclusive');
  console.assert(goldOnly([{ type: 'gold' }, { type: 'purple' }, { type: 'gold' }]).length === 2, 'goldOnly: gold events only');
  console.assert(coreRows([{ title: 'a' }, { title: 'b', comunita: true }, { title: 'c', comunita: false }]).length === 2 && coreRows(null).length === 0, 'coreRows: drops comunita rows, tolerates a missing island');
  // 0255: campus scoping. One fixture, both helpers, and the trap in each direction: a PE
  // comunita row must SURVIVE on its own campus calendar and must NOT reach the City band.
  var CS_FIX = {
    calendarEvents: [{ title: 'city-core' }, { title: 'city-workshop', comunita: true }],
    peEvents: [{ pe: 'thonglor', title: 'tl-core' }, { pe: 'thonglor', title: 'tl-workshop', comunita: true },
               { pe: 'samakee', title: 'smk-workshop', comunita: true }]
  };
  console.assert(/community\/#ev-2026-10-22$/.test(commHref({ comunita: true, date: '2026-10-22' })) && commHref({ date: '2026-10-22' }) === null, 'commHref: comunita rows deep-link to their community/ card, others get null');
  console.assert(commHref({ comunita: true, date: '2026-10-09', href: 'compass-isb/' }) === null && /community\/#ev-2026-10-05$/.test(commHref({ comunita: true, date: '2026-10-05', href: 'community/' })), 'commHref: a comunita row with its own page gets null (0277); href community/ still lands on its card');
  console.assert(/purple-elephant\/downtown\/activities\/#ev-2026-11-10$/.test(commHref({ comunita: true, date: '2026-11-10', pe: 'thonglor' })) && /purple-elephant\/samakee\/activities\/#ev-2026-11-12$/.test(commHref({ comunita: true, date: '2026-11-12', pe: 'samakee' })), 'commHref: a PE comunita row lands on its own campus La Comunita card');
  console.assert(calSurfaceRows(CS_FIX, null).length === 2 && calSurfaceRows(CS_FIX, null).some(function (e) { return e.comunita; }), 'calSurfaceRows: City calendar KEEPS its comunita rows (0272)');
  console.assert(calSurfaceRows(CS_FIX, 'thonglor').length === 2 && calSurfaceRows(CS_FIX, 'thonglor').some(function (e) { return e.comunita; }), 'calSurfaceRows: a PE calendar KEEPS its own comunita rows');
  console.assert(calSurfaceRows(CS_FIX, 'thonglor').every(function (e) { return e.pe === 'thonglor'; }), 'calSurfaceRows: one campus only, never a sibling campus');
  console.assert(comingUpRows(CS_FIX).length === 2 && !comingUpRows(CS_FIX).some(function (e) { return e.pe; }), 'comingUpRows: City core + City comunita, and NO PE row of any kind');
  console.assert(calSurfaceRows({ peEvents: [{ pe: 'thonglor' }, { pe: 'thonglor', homeonly: true }] }, 'thonglor').length === 1, 'homeonly (0288): the PE branch of calSurfaceRows drops it too');
  console.assert(calSurfaceRows({ calendarEvents: [{ title: 'a' }, { title: 'h', homeonly: true }] }, null).length === 1 && comingUpRows({ calendarEvents: [{ title: 'a' }, { title: 'h', homeonly: true }] }).length === 2, 'homeonly (0288): calSurfaceRows drops it, comingUpRows keeps it');
  console.assert(calSurfaceRows({}, null).length === 0 && calSurfaceRows({}, 'thonglor').length === 0 && comingUpRows({}).length === 0, 'campus scoping: tolerates missing islands');
  console.assert(Object.keys(expandByDate([{ date: '2026-10-12', until: '2026-10-16', title: 'x' }])).length === 5, 'expandByDate: until four days out yields five day keys');
  console.assert(Object.keys(expandByDate([{ date: '2026-10-12', title: 'x' }])).length === 1, 'expandByDate: no until yields one day key');
  console.assert(Object.keys(expandByDate([{ date: '2027-07-26', until: '2027-08-06', cat: 'event', title: 'x' }])).length === 10, 'expandByDate: event range skips Sat/Sun');
  console.assert(Object.keys(expandByDate([{ date: '2026-12-21', until: '2027-01-10', cat: 'holiday', title: 'x' }])).length === 21, 'expandByDate: holiday range keeps weekends');
  console.assert(termEnd([{ date: '2026-12-18', title: 'Last day of Term 1' }], '2026-07-11') === '2026-12-18', 'termEnd: next term close');
  console.assert(termEnd([{ date: '2026-08-01', title: 'x' }], '2026-01-01') === '2026-05-01', 'termEnd: 120-day fallback');
  console.assert(isDraftPage('glossary', ['glossary', 'refunds']) && !isDraftPage('calendar-print', ['glossary']), 'isDraftPage: membership');
  // Booking window lifecycle (plan 1.4, F5): from-1d / from / mid / until / until+1d,
  // plus the legacy-shaped-row trap (no from/until must never render as booking).
  console.assert(!bookingState({ from: '2026-08-10', until: '2026-08-19' }, '2026-08-09').show, 'bookingState: hidden the day before from');
  console.assert(bookingState({ from: '2026-08-10', until: '2026-08-19' }, '2026-08-10').days === 9, 'bookingState: opens on from with 9 days left');
  console.assert(bookingState({ from: '2026-08-10', until: '2026-08-19' }, '2026-08-15').closes === '4 days left', 'bookingState: mid-window copy');
  console.assert(bookingState({ from: '2026-08-10', until: '2026-08-19' }, '2026-08-19').closes === 'Closes today', 'bookingState: closes-today on until');
  console.assert(!bookingState({ from: '2026-08-10', until: '2026-08-19' }, '2026-08-20').show, 'bookingState: gone after until');
  console.assert(!bookingState({ date: '2026-08-19', label: 'x' }, '2026-08-15').show, 'bookingState: legacy regWindows shape never books');
  // noSchoolNote (2026-08-06): the two real sheet rows that must NOT get the line, pinned so a
  // future simplification back to `aud === 'holiday'` fails here instead of on a family's screen.
  console.assert(noSchoolNote({ aud: 'holiday', sub: '' }), 'noSchoolNote: a plain holiday says it');
  console.assert(noSchoolNote({ aud: 'holiday', sub: 'to 16 Oct' }), 'noSchoolNote: a dated multi-day break says it');
  console.assert(!noSchoolNote({ aud: 'holiday', sub: 'Normal school day' }), 'noSchoolNote: a tagged holiday that is a working day must NOT say it (Visakha Bucha)');
  console.assert(!noSchoolNote({ aud: 'holiday', sub: 'No school for children; Teacher In-Service Day' }), 'noSchoolNote: never doubles a row that already says it');
  console.assert(!noSchoolNote({ aud: 'parent', sub: '' }) && !noSchoolNote({ aud: 'child', sub: '' }), 'noSchoolNote: non-holiday audiences never say it');
  // thaiHolidayUrl (0142): every real title in the sheet today, both sides. The deny list is the
  // half worth pinning: these ELC closures are all tagged aud:holiday, and a link from a staff
  // development day to a page of Thai national holidays is wrong in a way nobody would report.
  ['The Queen Mother\'s Birthday Holiday', 'King Chulalongkorn Memorial Day', 'King Rama IX Birthday and National Day',
   'Chakri Day', 'Coronation Day', 'Makha Bucha Day', 'Visakha Bucha Day', 'Thai New Year, Songkran',
   'Songkran Holiday', 'King Vajiralongkorn\'s Birthday'].forEach(function (title) {
    console.assert(thaiHolidayUrl({ aud: 'holiday', title: title }) === THAI_HOLIDAY_URL, 'thaiHolidayUrl: "' + title + '" is a Thai public holiday and links out');
  });
  ['Professional Development Day', 'International Schools Holiday', 'Holiday: ELC October mid-term break',
   'Holiday: Christmas and New Year', 'Summer holiday', 'Holiday: Office and Accounting open',
   'School holiday: office open'].forEach(function (title) {
    console.assert(thaiHolidayUrl({ aud: 'holiday', title: title }) === null, 'thaiHolidayUrl: "' + title + '" is ELC\'s own closure and must NOT link to Thai holidays');
  });
  console.assert(thaiHolidayUrl({ aud: 'parent', title: 'Songkran party' }) === null, 'thaiHolidayUrl: only holiday rows');
  console.assert(thaiHolidayUrl({ aud: 'holiday', title: 'Chakri Day', href: 'chakri/' }) === null, 'thaiHolidayUrl: a real page always outranks the reference');
  console.assert(thaiHolidayUrl({ aud: 'holiday', title: 'Chakri Day', ext: 'https://www.elc.ac.th/x/' }) === null, 'thaiHolidayUrl: an existing ext link is never overridden');
  console.assert(thaiHolidayUrl({ aud: 'holiday', title: 'Visakha Bucha Day : normal school day' }) === THAI_HOLIDAY_URL, 'thaiHolidayUrl: still a Thai holiday even on a day ELC stays open');
  console.assert(extSiteLabel('https://form.jotform.com/263021339584457') === 'the registration page' && !isFormUrl(THAI_HOLIDAY_URL), 'extSiteLabel: a Jotform is the registration page, never Thai public holidays (0222 A)');
  console.assert(extSiteLabel('https://www.elc.ac.th/summer-school/') === 'the school site' && extSiteLabel(THAI_HOLIDAY_URL) === 'Thai public holidays', 'extSiteLabel: names the real destination, never calls a third-party page the school site');
  // 0143: one predicate behind BOTH the aria-label and the visible Coming-up label. The visible
  // one was hardcoded for a month after extSiteLabel shipped, so pin the thing they now share.
  console.assert(isElcUrl('https://www.elc.ac.th/summer-school/') && !isElcUrl(THAI_HOLIDAY_URL), 'isElcUrl: shared by the visible Coming-up label and extSiteLabel, so no surface announces a third-party page as the school site');

  // dayEvHref (0131): the exact revert Trevor found is planted here. A campus strip entry with
  // nowhere of its own to go must be a non-link, never the City calendar; the City home keeps
  // its fallback, because there /calendar/ IS where more detail lives.
  console.assert(dayEvHref(null, null, true, '../../') === null, 'dayEvHref: a campus row with no destination is NOT a link (never the City calendar)');
  console.assert(dayEvHref(null, null, false, '', true) === null && dayEvHref(null, 'https://x.test/', false, '', true) === 'https://x.test/', 'dayEvHref (0288): a homeonly row never falls back to calendar/, but keeps its page or ext link');
  console.assert(dayEvHref(null, null, false, '') === 'calendar/', 'dayEvHref: the City home still falls back to its own calendar');
  console.assert(dayEvHref('hopes-and-wishes/', null, true, '../../') === 'hopes-and-wishes/', 'dayEvHref: a campus row WITH a page still links');
  console.assert(dayEvHref(null, 'https://www.elc.ac.th/summer-school/', true, '../../') === 'https://www.elc.ac.th/summer-school/', 'dayEvHref: a campus row with an external link still links');
  // href grammar (plan 1.2/1.8): bare site-relative directory paths only.
  console.assert(HREF_RE.test('hopes-and-wishes/') && HREF_RE.test('events/sports-day/'), 'href grammar: accepts dir paths');
  console.assert(!HREF_RE.test('/abs/') && !HREF_RE.test('../up/') && !HREF_RE.test('https://x.test/') && !HREF_RE.test('no-slash'), 'href grammar: rejects abs, dot-segments, schemes, non-dir');
  console.assert(extUrl({ ext: 'https://www.elc.ac.th/summer-school/' }) && !extUrl({ ext: '/local/' }) && !extUrl({ ext: 'javascript:alert(1)' }) && !extUrl({ ext: 'https://x/" onmouseover="y' }) && !extUrl({ href: 'x/' }), 'extUrl: https only, rejects relative / js-scheme / attribute-breakout / missing');

  // Delegated: any .ics-btn downloads its event, named after it (issue 0032).
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.ics-btn');
    if (!btn) return;
    e.preventDefault();
    var date = btn.getAttribute('data-date'), title = btn.getAttribute('data-title');
    if (!date || !title) return;
    var ev = {
      date: date, title: title, sub: btn.getAttribute('data-sub') || '',
      href: btn.getAttribute('data-href') || null, until: btn.getAttribute('data-until') || null,
      time: null /* all-day for families, 2026-12-08: see addBtns; also covers hand-written data-time */, venue: btn.getAttribute('data-venue') || null
    };
    icsDownload(toICS(ev), icsFilename(ev));
  });

  // The whole-year / key-dates snapshot download buttons were retired in P4 pass A
  // (UC-1): a downloaded .ics never updates, so it is the confusing path. The live
  // feed is served headless at api/v1/elc-calendar.ics (build-api.mjs) for the
  // subscribe UI that lands with the source-of-truth ADR at v0.9/1.0. toICSAll +
  // goldOnly stay as tested helpers for that UI. Per-event add-to-calendar remains.

  // Share buttons (issue 0032 F10): delegated. Native share, else LINE share URL.
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.share-btn');
    if (!btn) return;
    e.preventDefault();
    var url = btn.getAttribute('data-url') || location.href;
    var title = btn.getAttribute('data-title') || document.title;
    if (navigator.share) { navigator.share({ title: title, url: url }).catch(function () {}); }
    else { window.open('https://social-plugins.line.me/lineit/share?url=' + encodeURIComponent(url), '_blank', 'noopener'); }
  });

  /* Group sheets (issues 0067, 0174). One opener, three consumers.

     Desktop: each nav group is a details.nav-dd whose .dd-panel holds that group's
     destinations. Mobile: the matching tab carries data-sheet="<group>" and opens
     that SAME panel as a bottom sheet, cloned at open time, reusing the day-sheet
     convention (.cal-pop + body.sheet-open). Cloning from the header is what keeps
     the two honest: the sheet and the dropdown are one markup, so they cannot
     disagree, and the hrefs already carry this page's depth.

     0174 retired the #centres-tab special case this generalises. It also repaired a
     real hole: Centres was a <button>, so with JS off it did nothing. Every tab is
     now a real anchor at its group's page (Sign up -> activities/, Documents ->
     policies/, Centres -> the City School front door, which is the switcher's own
     first row), and the opener only intercepts the tap when JS is running. The
     aria-haspopup/aria-expanded pair is set HERE rather than in the markup for the
     same reason: with JS off those tabs are plain links and must not claim a dialog.

     Panels are found by data-sheet-panel, tabs by data-sheet, and a tab whose panel
     is missing is simply left as a link. tools/check-chrome.py asserts the two sets
     match, so a half-wired group fails the gate rather than dying quietly here. */
  (function () {
    // Desktop label + the sheet's copy of it: mark the centre this page belongs to.
    // Runs before any clone, so the clone carries the marker for free.
    var sw = document.querySelector('.campus-switch');
    if (sw) {
      var centreOf = function (href) {
        if (/purple-elephant\/downtown\//.test(href)) return 'thonglor';
        if (/purple-elephant\/samakee\//.test(href)) return 'samakee';
        return 'city';
      };
      var here = /\/purple-elephant\/downtown(\/|$)/.test(location.pathname) ? 'thonglor'
               : /\/purple-elephant\/samakee(\/|$)/.test(location.pathname) ? 'samakee'
               : 'city';
      var links = sw.querySelectorAll('.campus');
      for (var i = 0; i < links.length; i++) {
        if (centreOf(links[i].getAttribute('href')) === here) {
          links[i].classList.add('active');
          links[i].setAttribute('aria-current', 'page');
        }
      }
    }

    var sheet = null;    // the open .cal-pop, or null
    var opener = null;   // the tab that opened it, or null
    function closeSheet(returnFocus) {
      if (!sheet) return;
      sheet.remove(); sheet = null;
      document.body.classList.remove('sheet-open');
      if (opener) {
        opener.setAttribute('aria-expanded', 'false');
        if (returnFocus) opener.focus();
        opener = null;
      }
    }
    function openSheet(tab, panel) {
      var again = (opener === tab);   // tapping the open group's tab closes it
      closeSheet(false);
      if (again) return;
      opener = tab;
      sheet = document.createElement('div');
      sheet.className = 'cal-pop';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', panel.getAttribute('data-sheet-label') || 'Choose a page');
      sheet.tabIndex = -1;
      sheet.appendChild(panel.cloneNode(true));   // depth-correct links + any .active marker
      document.body.appendChild(sheet);
      document.body.classList.add('sheet-open');
      tab.setAttribute('aria-expanded', 'true');
      sheet.focus();
    }
    var tabs = document.querySelectorAll('.tab[data-sheet]');
    for (var t = 0; t < tabs.length; t++) {
      (function (tab) {
        var panel = document.querySelector('.dd-panel[data-sheet-panel="' + tab.getAttribute('data-sheet') + '"]');
        if (!panel) return;   // no panel: leave the tab as the plain link it already is
        tab.setAttribute('aria-haspopup', 'dialog');
        tab.setAttribute('aria-expanded', 'false');
        tab.addEventListener('click', function (e) {
          // Let a modified click do what the reader asked (new tab, download).
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          openSheet(tab, panel);
        });
      })(tabs[t]);
    }
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(true); });
    // Tap outside the sheet (and not on the tab that opened it) closes it.
    document.addEventListener('click', function (e) {
      if (!sheet) return;
      if (sheet.contains(e.target) || (opener && opener.contains(e.target))) return;
      closeSheet(false);
    });
  })();

  // Add/share cluster toggle (0055): reveal the three controls on mobile. Delegated so it
  // covers every agenda row; the inner add/share buttons keep their own handlers above.
  document.addEventListener('click', function (e) {
    var t = e.target.closest('.cal-actions-toggle');
    if (!t) return;
    var wrap = t.closest('.cal-actions');
    if (!wrap) return;
    var open = wrap.classList.toggle('open');
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  // Draft chip (sprint 3 D5): a page still being finalised gets a visible marker at
  // the top of its content root. Reuses the .status.soon pill look; no new CSS (rule 7).
  // Matched on [data-page], NOT main[data-page] (issue 0090): every content root is a
  // <main> today, but tying the chip to the element name means a data-page on anything
  // else renders no chip and reports no error. The key is the contract, not the tag.
  var draftRoot = document.querySelector('[data-page]');
  if (draftRoot && isDraftPage(draftRoot.dataset.page, P.draftPages)) {
    var chip = document.createElement('div');
    chip.className = 'status soon draft-chip';
    chip.textContent = 'We are finalising this page. Details may change.';
    draftRoot.insertBefore(chip, draftRoot.firstChild);
  }

  // School status banner (issue 0031): injected under the header on every page
  // when PORTAL.status is set and not expired. Dismiss lasts the browser session.
  if (P.status && P.status.expires >= bkkToday && !sessionStorage.getItem('elc-status-seen-' + P.status.expires)) {
    var banner = document.createElement('div');
    banner.className = 'status-banner ' + (P.status.level === 'alert' ? 'alert' : 'notice');
    banner.innerHTML = '<div class="sb-inner"><strong>' + P.status.title + '</strong><span>' + P.status.body + '</span>' +
      '<button type="button" class="sb-x" aria-label="Dismiss">&times;</button></div>';
    var hdr = document.querySelector('header');
    if (hdr) hdr.parentNode.insertBefore(banner, hdr.nextSibling);
    banner.querySelector('.sb-x').onclick = function () {
      sessionStorage.setItem('elc-status-seen-' + P.status.expires, '1');
      banner.remove();
    };
  }

  // Status page body (#status-now): current state in full, or the calm default.
  var statusNow = document.getElementById('status-now');
  if (statusNow) {
    if (P.status && P.status.expires >= bkkToday) {
      statusNow.innerHTML = '<div class="doc-row">' + ic(P.status.level === 'alert' ? 'ALERT' : 'NOTE') +
        '<div class="meta"><div class="nm">' + P.status.title + '</div><div class="sub">' + P.status.body + '</div></div></div>';
    } else {
      statusNow.innerHTML = '<div class="doc-row">' + ic('OK') +
        '<div class="meta"><div class="nm">Everything is running as normal.</div>' +
        '<div class="sub">All campuses are open on their usual hours today.</div></div></div>';
    }
  }

  // Booking windows strip (plan 1.4; P4 pass A): rendered wherever #reg-windows exists
  // (home = inside the This-week band, under its eyebrow). The legacy regWindows
  // countdown path is retired (its two sport rows are calendarEvents now). Booking rows
  // are hand-kept PORTAL.bookingWindows, bounded from..until, whole row = one anchor,
  // no add-to-calendar. The mount self-removes when no booking window is open.
  var winMount = document.getElementById('reg-windows');
  if (winMount) {
    var bookRows = (P.bookingWindows || []).map(function (w) {
      var st = bookingState(w, bkkToday);
      var bHref = st.show && w.label ? evHref(w.href) : null;
      if (!bHref) return '';
      var u = new Date(w.until + 'T00:00:00Z');
      return '<a class="win-row book-row" href="' + bHref + '" aria-label="' + escAttr(w.label) + ' · booking page">' +
        '<span class="win-date num">to ' + u.getUTCDate() + ' ' + FN_MONS[u.getUTCMonth()] + '</span>' +
        '<div class="win-main"><div class="wt">' + w.label + '</div>' +
        (w.sub ? '<div class="ws">' + w.sub + '</div>' : '') + '</div>' +
        '<span class="win-count">' + st.closes + '</span></a>';
    }).join('');
    if (!bookRows) { winMount.remove(); }
    else { winMount.innerHTML = bookRows; }
  }

  // La Comunità (sprint 4, issue 0039). The `community` flag and its two consumers
  // (#community-events "Coming up" strip, #giving-next fundraiser card) were retired
  // in 0102: the sheet's City tab dropped the column and giving/ is archived (0100).
  // commRow is one event row (dated, linked title, add-to-calendar), used by the
  // comunita sections below (issue 0071). extLabel names what an external link opens.
  function commRow(e, extLabel) {
    var d = new Date(e.date + 'T00:00:00Z');
    var mHref = evHref(e.href);   // plan 1.2: same linked-title rule as the agendas
    var mExt = mHref ? null : extUrl(e);   // else, an external https link (round 4)
    // 0112: a bare row (no page, no ext link) says when its details land, while the
    // programme is still held. Every row through here is comunita by construction
    // (comunitaRows is the only caller's source), so no comunita check is needed.
    var mInner = '<div class="et">' + e.title + '</div>' +
      (e.sub ? '<div class="es">' + e.sub + '</div>' : '') +
      (!mHref && !mExt ? '<div class="es">' + (dueLive && PROG.dueShort ? PROG.dueShort : 'Coming') + '</div>' : '');
    return '<div class="ev-row"><span class="dte">' + DOW[d.getUTCDay()] + ' ' + pad(d.getUTCDate()) + ' ' + FN_MONS[d.getUTCMonth()] + '</span>' +
      '<div class="ev-main">' + ((mHref || mExt) ? '<a class="ev-link" href="' + (mHref || mExt) + '"' + (mExt ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + escAttr(e.title) + (mExt ? extLabel : ' · event page') + '">' + mInner + '</a>' : mInner) + '</div>' +
      addBtns(e.date, e.title, e.sub, e.href, e.until, e.time, e.venue) + '</div>';
  }

  // La Comunità split sections (issue 0071): the comunita rows that coreRows() filters
  // off the core calendar surfaces land HERE instead. #community-workshops = upcoming
  // comunita rows of any non-social cat; #community-mornings = cat 'social', shown as
  // "Coffee mornings" (0227: that IS their name now, not a display alias). Both islands feed in, so a
  // PE-tab comunita row is never invisible (no campus chip yet: copy/CD pass). A title
  // links out only when the row carries a registration URL on ext (Jotform etc.:
  // progressive enrichment, no hard content gate). Same self-remove-when-empty idiom
  // (air-tile pattern), so the page ships inert until Sarah flags rows.
  //
  // 0079 (2026-08-03): workshops separated FULLY from the calendar, and this section is
  // their canonical home, so it STANDS EVEN WHEN EMPTY with an honest waiting line:
  // self-removing would leave workshops with no home at all until Sarah's column lands.
  // Coffee mornings keep the self-remove idiom; that section carries no such promise.
  // Sarah's 2026-08-05 sweep flags comunita on rows whose cat is 'event' too (open
  // houses, atelier experiences, drama evenings), so the workshops section takes every
  // non-social comunita row: a flagged row must never be invisible (0071 promise).
  function comunitaRows(social) {
    // Dedupe by date+title: a cross-campus event is flagged on the City tab AND a
    // PE tab by design (each campus calendar shows its own array), but this page
    // concats all three, so the same evening rendered twice (Trevor 2026-08-05).
    var seen = {};
    return (P.calendarEvents || []).concat(P.peEvents || [])
      .filter(function (e) { return e.comunita && (e.cat === 'social') === social && e.date >= bkkToday; })
      .filter(function (e) { var k = e.date + '|' + e.title; if (seen[k]) return false; return (seen[k] = true); })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  }
  [{ id: 'community-workshops', social: false, heading: 'Workshops', stands: true,
     empty: 'The year\'s parent workshops are being confirmed with the team. Every one of them will appear here, with its sign-up link, as it lands.' },
   { id: 'community-mornings', social: true, heading: 'Coffee mornings', stands: false }].forEach(function (sec) {
    var mount = document.getElementById(sec.id);
    if (!mount) return;
    var rows = comunitaRows(sec.social);
    if (!rows.length && !sec.stands) { mount.remove(); return; }
    mount.hidden = false;
    mount.className = 'section';
    mount.innerHTML =
      '<div class="sec-eyebrow"><span class="eyebrow">' + sec.heading + '</span><span class="ln"></span></div>' +
      (rows.length
        ? rows.map(function (e) { return commRow(e, ' · registration page'); }).join('')
        : '<p class="page-note">' + sec.empty + '</p>');
  });

  /* The programme hold, in ONE place (issues 0127 + 0137, relays #58 + #61).
     Trevor: "workshops and social mornings will be published on Friday August 14th." (his
     words at the time; those social mornings are called coffee mornings since 0227.)
     Any [data-details-due] element carries the promise while PORTAL.programme.published
     is false and empties when it flips, and any [data-details-hold] block is shown only
     while the wait is real. The date is never written into markup: it lives once, in
     data.js, as copy. Flipping the switch is a deliberate deploy, not a midnight. */
  document.querySelectorAll('[data-details-due]').forEach(function (el) {
    el.textContent = dueLive ? (PROG.dueLong || '') : '';
  });
  document.querySelectorAll('[data-details-hold]').forEach(function (el) {
    if (dueLive) { el.hidden = false; } else { el.remove(); }
  });
  /* The other side of the same switch: listings that only become honest once the programme
     is official. While the wait is real they are removed outright. AFTER the date this does
     nothing at all, deliberately: the section mounts above have already decided whether they
     have rows to show, and un-hiding here would override that and print an empty section. */
  if (dueLive) {
    document.querySelectorAll('[data-details-ready]').forEach(function (el) { el.remove(); });
  }

  // Contact chips: any [data-contact="office|activities"] gets the live email
  // (and phone when it exists) from PORTAL.contacts, one edit point site-wide.
  var chips = document.querySelectorAll('[data-contact]');
  if (chips.length && P.contacts) {
    chips.forEach(function (el) {
      var c = P.contacts[el.getAttribute('data-contact')];
      if (!c) return;
      // No phone on the contact = email only (the cp contact is email-only by
      // design, 2026-08-05; "Phone coming" would be a false promise there).
      // The house format brackets the Thai trunk zero (+66 (0)2 381 2919). E.164 drops it
      // after the country code, so "(0)" goes before the punctuation strip - otherwise the
      // link dials +66023812919, which some handsets refuse outright (issue 0163). The
      // printed string keeps the brackets: display and dial string are separate facts.
      var phone = c.phone
        ? ' &middot; <a href="tel:' + c.phone.replace('(0)', '').replace(/[^+0-9]/g, '') + '">' + c.phone + '</a>'
        : '';
      el.innerHTML = '<a href="mailto:' + c.email + '">' + c.email + '</a>' + phone;
    });
  }

  // Office-hours strip (sprint 3 P7): any [data-strip="office"]. null renders one
  // honest "coming" row (shared stripRows helper, D3).
  var offStrips = document.querySelectorAll('[data-strip="office"]');
  if (offStrips.length) {
    var offRows = (P.officeHours && P.officeHours.length)
      ? P.officeHours.map(function (o) { return { nm: o.campus, sub: [o.hours, o.note].filter(Boolean).join(' · ') }; })
      : [{ nm: 'Office hours coming', sub: '' }];
    var offHtml = stripRows(offRows, 'HRS');
    offStrips.forEach(function (el) { el.innerHTML = offHtml; });
  }

  // Outdoor-air tile (sprint 3 F4): #air-tile. null = removed (no tile). Otherwise
  // one row: today's outdoor-play decision, the note, and when it was updated.
  var airTile = document.getElementById('air-tile');
  if (airTile && !P.air) { airTile.remove(); }
  else if (airTile) {
    var AIR_MSG = { good: 'Outdoor play is on today', caution: 'Outdoor time is shortened today', indoor: 'We are indoors today' };
    var airSub = [P.air.note, P.air.updated ? 'Updated ' + P.air.updated : ''].filter(Boolean).join(' · ');
    airTile.innerHTML = stripRows([{ nm: AIR_MSG[P.air.level] || 'Outdoor play update', sub: airSub }], 'AIR');
  }

  // Rail reachability (status page, sprint 3 W1/D4): #rails-health. Any failure =
  // the block is removed silently. Never "healthy/down": a 200 proves reachable only.
  var railsMount = document.getElementById('rails-health');
  if (railsMount) {
    // Remove the whole section (eyebrow included), not just the inner list, so a
    // down worker leaves no orphan heading. Falls back to the mount if unwrapped.
    var railsKill = function () { (railsMount.closest('.section') || railsMount).remove(); };
    try {
      fetch('https://elc-ops.elcportal.workers.dev/api/rails', { cache: 'no-store' })
        .then(function (r) { if (!r.ok) throw 0; return r.json(); })
        .then(function (data) {
          var rails = Array.isArray(data) ? data : (data && data.rails) || [];
          if (!rails.length) throw 0;
          railsMount.innerHTML = rails.map(function (rl) {
            var ok = rl.ok || rl.reachable;
            return '<div class="doc-row">' + ic(ok ? 'OK' : '...') +
              '<div class="meta"><div class="nm">' + rl.name + '</div>' +
              '<div class="sub">' + (ok ? 'Reachable, checked just now' : 'Could not reach just now. We are re-checking.') + '</div></div></div>';
          }).join('');
        })
        .catch(railsKill);
    } catch (e) { railsKill(); }
  }

  // Safeguarding lead cards (#dsl-cards): one per PORTAL.safeguarding entry;
  // stays empty (generic route only) until real names are confirmed.
  var dsl = document.getElementById('dsl-cards');
  if (dsl && !(P.safeguarding && P.safeguarding.length)) dsl.remove();
  else if (dsl) {
    dsl.innerHTML = P.safeguarding.map(function (s) {
      return '<div class="doc-row">' + ic('DSL') +
        '<div class="meta"><div class="nm">' + s.name + ' &middot; ' + s.campus + '</div>' +
        '<div class="sub">' + s.role + '</div></div>' +
        '<div class="rt"><a class="tag" href="mailto:' + s.email + '">Email</a></div></div>';
    }).join('');
    var intro = document.getElementById('dsl-pending');
    if (intro) intro.remove();
  }

  // Greet eyebrow: live date, Asia/Bangkok, "Tuesday 7 July 2026 · Term 1".
  var greet = document.getElementById('greet-date');
  if (greet) {
    greet.textContent = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Bangkok', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date()).replace(',', '') + ' · ' + P.term;
  }

  // Leadership note rotation: latest note whose `from` <= today, Bangkok civil date.
  var noteTitle = document.getElementById('note-title');
  if (noteTitle && P.notes && P.notes.length) {
    var current = null;
    P.notes.forEach(function (n) { if (n.from <= bkkToday) current = n; });
    if (current) {
      document.getElementById('note-eyebrow').textContent = current.eyebrow;
      document.getElementById('note-when').textContent = current.when;
      noteTitle.textContent = current.title;
      document.getElementById('note-body').textContent = current.body;
      document.getElementById('note-sig').textContent = current.sig;
      // Note CTA (plan 1.5): optional expiring link after the body. createElement +
      // textContent only: the note is this file's textContent surface, and stays so.
      // Renders only with BOTH href and label, and only until `until` (inclusive).
      // 0138 (Trevor, relay #62): a cta may name a CONTACT instead of a page, and renders
      // as a mailto built from PORTAL.contacts, so his address has the same one edit point
      // every other address on the site has. Still createElement + textContent: the address
      // comes from the contacts map, never from free text in the note.
      var noteBody = document.getElementById('note-body');
      var ctaLive = current.cta && current.cta.label && (!current.cta.until || current.cta.until >= bkkToday);
      var ctaMail = ctaLive && current.cta.contact && P.contacts && P.contacts[current.cta.contact];
      var ctaHref = ctaMail ? ('mailto:' + ctaMail.email) : (ctaLive ? evHref(current.cta.href) : null);
      if (ctaHref && noteBody) {
        var ctaA = document.createElement('a');
        ctaA.className = 'note-cta';
        ctaA.href = ctaHref;
        ctaA.textContent = current.cta.label;
        noteBody.parentNode.insertBefore(ctaA, noteBody.nextSibling);
      }

      // Read-state + past-note history (Trevor 2026-07-21). Device-local only: the card
      // (a native <details>) auto-opens for a note this device has not seen, marks it
      // read on first view, then stays collapsed until a newer note appears. Past notes
      // scroll inside the card (revealed on expand). JS-off = the static <details open>.
      var noteCard = document.getElementById('home-note');
      if (noteCard) {
        var SEEN_KEY = 'elcp:note-seen';
        var seen = null;
        try { seen = localStorage.getItem(SEEN_KEY); } catch (e) {}   // private mode: no store, stays open
        var isNew = seen !== current.from;
        noteCard.open = isNew;
        // ponytail: mark read on first view of a new note, not on an explicit collapse
        // click, so a returning device is never nagged. Upgrade path if "read" must mean
        // dwell/scroll: gate this write behind an IntersectionObserver + timer.
        if (isNew) { try { localStorage.setItem(SEEN_KEY, current.from); } catch (e) {} }

        // History: notes already live (from <= today) other than the current, newest first.
        var byFromDesc = function (a, b) { return b.from.localeCompare(a.from); };
        console.assert([{ from: '2026-07-01' }, { from: '2026-08-17' }].slice().sort(byFromDesc)[0].from === '2026-08-17', 'note history: newest first');
        var hist = document.getElementById('note-history');
        var past = (P.notes || []).filter(function (n) { return n.from <= bkkToday && n.from !== current.from; }).sort(byFromDesc);
        if (hist && past.length) {
          var hf = document.createDocumentFragment();
          var lbl = document.createElement('div');
          lbl.className = 'nh-label';
          lbl.textContent = 'Earlier notes';
          hf.appendChild(lbl);
          past.forEach(function (n) {
            var it = document.createElement('article');
            it.className = 'nh-item';
            var w = document.createElement('div'); w.className = 'nh-when'; w.textContent = n.when || '';
            var h = document.createElement('h3'); h.className = 'nh-title'; h.textContent = n.title || '';
            var b = document.createElement('p'); b.className = 'nh-body'; b.textContent = n.body || '';
            it.appendChild(w); it.appendChild(h); it.appendChild(b);
            hf.appendChild(it);
          });
          hist.appendChild(hf);
          hist.hidden = false;
        }
      }
    }
  }

  // Quick notice (issue 0148, Trevor 2026-08-07): the second note tile, for a short-lived
  // message to families. Newest live PORTAL.notices entry wins (from..until inclusive,
  // Bangkok civil dates); the mount REMOVES ITSELF when none is open, which is what "clears
  // itself after N days" means mechanically: nothing expires by elapsed time, the last day
  // is written down in data.js. textContent only, same as the note. No history: a cleared
  // notice is gone by design.
  var noticeCard = document.getElementById('notice');
  if (noticeCard) {
    var liveNotice = null;
    (P.notices || []).forEach(function (n) {
      if (n.from <= bkkToday && (!n.until || n.until >= bkkToday)) liveNotice = n;
    });
    console.assert(!(function (t) { return [{ from: '2026-08-07', until: '2026-08-10' }].some(function (n) { return n.from <= t && n.until >= t; }); })('2026-08-11'), 'notice: clears the day after until');
    if (!liveNotice) { noticeCard.remove(); }
    else {
      var nPhoto = document.getElementById('notice-photo');
      // alt stays "": the eyebrow names the person, so the headshot is decorative and
      // repeating the name would only add noise for a screen reader.
      if (liveNotice.photo) { nPhoto.src = ROOT + 'assets/img/' + liveNotice.photo; }
      else { nPhoto.remove(); }
      document.getElementById('notice-eyebrow').textContent = liveNotice.eyebrow || '';
      document.getElementById('notice-when').textContent = liveNotice.when || '';
      document.getElementById('notice-title').textContent = liveNotice.title || '';
      var nBody = document.getElementById('notice-body');
      nBody.textContent = liveNotice.body || '';
      document.getElementById('notice-sig').textContent = liveNotice.sig || '';
      // Optional cta, one link after the body. Internal pages only (evHref): a notice is
      // written in a hurry, so it never gets to mint a raw href.
      var nHref = liveNotice.cta && liveNotice.cta.label ? evHref(liveNotice.cta.href) : null;
      if (nHref) {
        var nA = document.createElement('a');
        nA.className = 'note-cta';
        nA.href = nHref;
        nA.textContent = liveNotice.cta.label;
        nBody.parentNode.insertBefore(nA, nBody.nextSibling);
      }
      noticeCard.hidden = false;
      // Read-state, same shape as the note but its own key: auto-open once per notice on
      // this device, collapsed after. Keyed on `from`, so a new notice re-opens the tile.
      var N_SEEN = 'elcp:notice-seen';
      var nSeen = null;
      try { nSeen = localStorage.getItem(N_SEEN); } catch (e) {}   // private mode: stays open
      noticeCard.open = nSeen !== liveNotice.from;
      if (noticeCard.open) { try { localStorage.setItem(N_SEEN, liveNotice.from); } catch (e) {} }
    }
  }

  // This-week strip (#week, home; P4 pass A): one Asia/Bangkok SUNDAY-TO-SATURDAY
  // week as day cards, each event linking into the calendar. Weeks start on Sunday
  // (relay #16, Trevor 2026-07-27) so a family checking on Sunday sees the week
  // ahead; a jump under the eyebrow flips the strip one week forward and back
  // (JS-injected next to the Full-calendar link: no JS, no dead control). Dots
  // carry the audience taxonomy (P4 pass B): the aud value IS the class
  // (.dot.parent/.child/.holiday: colour + shape via app.css), falling back to
  // .gold for a key date, then mono. Same 1:1 aud->class the grid uses; the home
  // key (.legend.wk) teaches it.
  var week = document.getElementById('week');
  if (week && P.calendarEvents) {
    var WK_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    /* 0123 (Trevor, relay #46): a Purple Elephant page carries data-pe on the strip mount, so
       "this week" is that campus's own week. Same one-line pattern the grid and agenda mounts
       already use (0064), reading the isolated peEvents array rather than a second data path.
       No data-pe (the City home) reads calendarEvents unchanged. */
    var wkPe = week.getAttribute('data-pe');
    var wkSrc = wkPe ? (P.peEvents || []).filter(function (e) { return e.pe === wkPe; }) : P.calendarEvents;
    /* 0236 (Trevor 2026-09-01, explicit yes in the exchange: "'parent coffee morning' isnt
       surfacing inside the 'next week' cards. Lets put it there"). The strip no longer reads
       through coreRows(), so comunita rows DO appear on it. This is the week strip only:
       coreRows() itself is untouched (the calendar month grid and agenda dropped the 0071 split
       separately, in 0272). The Coming up band made the same move on 2026-08-31 (0221); the strip was
       the last core surface where a family could look at the week of 7 September and see no
       coffee morning on it. Source array is unchanged, so a PE mount still shows only its own
       campus's rows. */
    var wkBy = expandByDate(wkSrc);   // 0236: comunita rows join the strip · 0114: multi-day rows mark every day
    var wkH = document.getElementById('wk-h');
    if (wkH) wkH.setAttribute('aria-live', 'polite');   // the heading announces the flip
    var renderWeek = function (off) {
      var wkSun = weekStart(isoPlusDays(bkkToday, off * 7));
      var wkCells = [];
      for (var wi = 0; wi < 7; wi++) {
        var wd = new Date(wkSun); wd.setUTCDate(wkSun.getUTCDate() + wi);
        var wIso = wd.toISOString().slice(0, 10);
        var wIsToday = wIso === bkkToday;
        var wEvs = wkBy[wIso] || [];
        var wDow = WK_DOW[wi] + (wIsToday ? ' &middot; Today' : '');
        var wEvsHtml = wEvs.length
          ? wEvs.map(function (e) {
              // 0236: a comunita row on the strip goes to ITS OWN block on community/, using the
              // same #ev-<date> deep link the Coming up band builds (see the frag line below in
              // the agenda block), NEVER to the row's `ext` Jotform. The strip's job is to land a
              // family on the event; the RSVP button lives on that block, and half these rows have
              // no href at all, so without this branch tapping "Parent coffee morning" would drop
              // a parent straight into a form with no context. The fragment is derived from the
              // row date at both ends, so nothing is typed in the sheet, and a fragment landing on
              // a page with no such id is an inert no-op. community/ is the canonical home for a
              // comunita row on either campus, so this is not the 0131 cross-campus fallback.
              var wComm = commHref(e);   // 0277: own page outranks the card
              var wxt = (wComm || evHref(e.href)) ? null : (extUrl(e) || thaiHolidayUrl(e));   // 0142
              var h = wComm || dayEvHref(evHref(e.href), wxt, !!wkPe, ROOT, e.homeonly);   // 0131: no cross-campus fallback
              // 2026-08-06 (Trevor): the Parents/Children keys came off the strip, so a holiday
              // says it in words instead of relying on a dot shape. Every day of a multi-day
              // break carries it, because 0114 expands the range across all of them.
              var wNote = noSchoolNote(e) ? '<span class="day-note">No school for children</span>' : '';
              var wInner = '<span class="dot' + (e.aud ? ' ' + e.aud : (e.type === 'gold' ? ' gold' : '')) + '"></span>' +
                '<span class="lbl">' + e.title + '</span>';
              return (h
                ? '<a class="day-ev" href="' + h + '"' + (wxt ? ' target="_blank" rel="noopener"' : '') + '>' + wInner + '</a>'
                : '<span class="day-ev">' + wInner + '</span>') + wNote;
            }).join('')
          : '<span class="day-none"></span>';
        wkCells.push('<div class="day' + (wIsToday ? ' today' : '') + '"><div class="day-top">' +
          '<span class="dow">' + wDow + '</span><span class="dnum">' + wd.getUTCDate() + '</span></div>' +
          '<div class="day-evs">' + wEvsHtml + '</div></div>');
      }
      week.innerHTML = wkCells.join('');
      if (wkH) wkH.textContent = off ? 'Next week' : 'This week';
      // Narrow screens: bring today's card into view without scrolling the page
      // vertically; next week has no today, so it opens at its Sunday.
      var wkToday = week.querySelector('.day.today');
      if (wkToday && window.matchMedia && window.matchMedia('(max-width:820px)').matches) {
        wkToday.scrollIntoView({ inline: 'center', block: 'nearest' });
      } else if (off) { week.scrollLeft = 0; }
    };
    // The week jump (relay #16): one flip between this week and next, injected into
    // the band header before the Full-calendar link. Look = scaffolding (rule 7).
    var wkHead = wkH && wkH.parentNode;
    if (wkHead) {
      var wkOff = 0;
      var wkJump = document.createElement('button');
      wkJump.type = 'button'; wkJump.className = 'wk-jump';
      var syncJump = function () {
        wkJump.innerHTML = wkOff ? '&larr; This week' : 'Next week &rarr;';
        wkJump.setAttribute('aria-label', wkOff ? 'Show this week' : 'Show next week');
      };
      syncJump();
      wkJump.addEventListener('click', function () {
        wkOff = wkOff ? 0 : 1; renderWeek(wkOff); syncJump();
      });
      wkHead.insertBefore(wkJump, wkHead.querySelector('.more'));
    }
    renderWeek(0);
  }

  // Date-range label for a card's grouped dates (sorted ISO). Single day "SAT 22 Aug";
  // range "MON 17 to TUE 18 Aug" ("to", never a dash: house idiom); cross-month keeps
  // both months. withDow adds the weekday (visible label); aria form drops it.
  function cuLabel(dates, withDow) {
    function part(iso, withMonth) {
      var d = new Date(iso + 'T00:00:00Z');
      return (withDow ? DOW[d.getUTCDay()] + ' ' : '') + d.getUTCDate() +
        (withMonth ? ' ' + FN_MONS[d.getUTCMonth()] : '');
    }
    var a = dates[0], b = dates[dates.length - 1];
    if (a === b) return part(a, true);
    return part(a, a.slice(0, 7) !== b.slice(0, 7)) + ' to ' + part(b, true);
  }
  console.assert(cuLabel(['2026-08-17', '2026-08-18'], true) === 'MON 17 to TUE 18 Aug', 'cuLabel: same-month range, month once');
  console.assert(cuLabel(['2026-08-22'], true) === 'SAT 22 Aug', 'cuLabel: single day');
  console.assert(cuLabel(['2026-09-28', '2026-10-02'], false) === '28 Sep to 2 Oct', 'cuLabel: cross-month keeps both, aria form drops the weekday');
  console.assert(cuLabel(['2026-10-12', '2026-10-16'], true) === 'MON 12 to FRI 16 Oct', 'cuLabel: a single multi-day row spans start to `until`');

  // 0261: the calendar agenda's date chip. A multi-day row states BOTH its dates, through
  // the same cuLabel the coming-up band already uses, so the two surfaces word a span
  // identically. agRow formatted the START only, which left `until` reaching a family
  // solely when a human retyped it into the sheet's `sub` column ("to 16 Oct"): 9 of 43
  // multi-day rows never got that reflex and read as one-day events, which is how Sarah
  // came to read U-Smile (27 to 30 Oct) as 27 Oct alone. Single-day rows are unchanged,
  // zero-padded chip included. Extracted from agRow so both halves are assertable: the
  // band and the agenda have drifted apart on `until` once already (0188).
  function agWhen(e) {
    var eEnd = (e.until && e.until >= e.date) ? e.until : e.date;
    if (eEnd > e.date) return cuLabel([e.date, eEnd], true);
    var d = new Date(e.date + 'T00:00:00Z');
    return DOW[d.getUTCDay()] + ' ' + pad(d.getUTCDate()) + ' ' + FN_MONS[d.getUTCMonth()];
  }
  console.assert(agWhen({ date: '2026-10-27', until: '2026-10-30' }) === 'TUE 27 to FRI 30 Oct', 'agWhen: a multi-day row states both dates (U-Smile, the 0261 report)');
  console.assert(agWhen({ date: '2026-10-27' }) === 'TUE 27 Oct', 'agWhen: a single-day row is unchanged');
  console.assert(agWhen({ date: '2026-11-03' }) === 'TUE 03 Nov', 'agWhen: a single-day chip stays zero-padded');
  console.assert(agWhen({ date: '2026-10-27', until: '2026-10-27' }) === 'TUE 27 Oct', 'agWhen: until equal to date is not a span');
  console.assert(agWhen({ date: '2026-10-27', until: '2026-10-20' }) === 'TUE 27 Oct', 'agWhen: a malformed until before date is not a span');
  console.assert(agWhen({ date: '2026-12-21', until: '2027-01-10' }) === 'MON 21 Dec to SUN 10 Jan', 'agWhen: a cross-month span keeps both months');

  // Coming up band (P4 pass A, supersedes the curated featuredEvents model): AUTOMATIC
  // next-14-days feed derived from calendarEvents. Rows sharing an href are one card
  // (dates merged); a pageless row is its own card. featuredEvents survives as an
  // editorial OVERLAY supplying title/blurb/go for a featured href.
  // THE WINDOW IS THE ONLY LIMITER (Trevor 2026-08-18, replacing the 30-day + cap-4
  // model): every event inside 14 days surfaces, none is cut, so a family never has to
  // click through to learn something was held back. The window shrank 30 -> 14 to pay for
  // that: modelled across the whole 26-27 calendar it renders 2 to 9 cards and is never
  // empty. The card CAP is gone, and with it the "+N more" header rewrite (nothing is
  // held back to count). pin:true is gone too (issue 0185, retired the day it shipped):
  // it existed only to lift a card above the cap fold, and with no fold it bought nothing
  // but a break in chronology. Order is chronological, ALWAYS, ties by sheet row order.
  // Card state (plan §4): linked (has a real page) -> anchor + "see details"; pageless
  // and page-owed (not holiday, not nopage) -> inert card + "coming soon" pill; holiday
  // or nopage -> inert card, no pill. Empty window -> the honest .ev-empty line.
  var agenda = document.getElementById('agenda');
  if (agenda && P.calendarEvents) {
    var CU_WINDOW_DAYS = 14;
    var cuHorizon = isoPlusDays(bkkToday, CU_WINDOW_DAYS);
    var featBy = {};
    (P.featuredEvents || []).forEach(function (f) { if (f && f.href) featBy[f.href] = f; });

    var cuMap = {}, cuOrder = [];
    // Core city rows PLUS every comunita row (both campus arrays): workshops are off the
    // calendar pages but each windowed one gets ITS OWN card here (Trevor 2026-08-05,
    // unbundling the single 0079 card). A pageless one renders the honest "Page coming
    // soon" pill and trips the check-coming-up gate: fail loudly, Trevor makes the page.
    // The `cat !== 'social'` clause came OUT 2026-08-31 (Trevor's explicit yes, issue
    // 0221: "I dont see social morning card on the 'coming up' which should default to
    // the community page") -- social mornings now card like every other comunita event,
    // landing on community/ via their rows' href. Rows sharing 'community/' still merge
    // into one card while co-windowed; the 0221 close records that trade.
    // 0255: CITY comunita rows only. This band renders on site/index.html, the City home,
    // so a Purple Elephant row never belongs in it: it now stays on its own campus's
    // calendar instead (calSurfaceRows). Source + reasoning at the helper.
    var cuSrc = comingUpRows(P);
    cuSrc.forEach(function (e) {
      // A multi-day row stays in the band while it is STILL RUNNING: the test is its
      // END date, not its start. The old start-only test dropped 13 rows across the year
      // the morning after each began -- the October break, Songkran, and the 18-day
      // Christmas holiday, which is why 22 to 27 Dec used to render "Nothing coming up"
      // in the middle of the closure it was meant to be announcing. expandByDate() has
      // read `until` this way all along; the band was the outlier, not the rule.
      var eEnd = (e.until && e.until >= e.date) ? e.until : e.date;
      if (!e.date || eEnd < bkkToday || e.date > cuHorizon) return;
      // 0225: a comunita row is its OWN card even when a co-windowed sibling shares
      // community/. Merging by href was a side effect of giving every comunita row the
      // same destination (0220 rev 4 / 0221), not intent -- 2026-08-05 already unbundled
      // the single 0079 card, and a merged card cannot say which event a family clicked.
      // Non-comunita rows still merge by href (two coffee-morning rows = one card).
      var key = (e.comunita ? null : e.href) || ('row:' + e.date + ':' + e.title);   // pageless rows never collide with an href group
      if (!cuMap[key]) { cuMap[key] = { rows: [], href: e.href || null }; cuOrder.push(key); }
      cuMap[key].rows.push(e);
    });
    var cuCards = cuOrder.map(function (key) {
      var g = cuMap[key];
      // Each row contributes its start AND its end, so cuLabel's first/last span the
      // real run: the October break reads "MON 12 to FRI 16 Oct", not a bare "MON 12 Oct"
      // with the end date exiled to the blurb. dates[0] is still the earliest start, so
      // `next` (the sort key) is unchanged for every single-day row.
      var dates = g.rows.reduce(function (acc, r) {
        acc.push(r.date);
        if (r.until && r.until > r.date) acc.push(r.until);
        return acc;
      }, []).sort();
      var ev = g.rows[0];
      var feat = g.href ? featBy[g.href] : null;
      var linkHref = g.href ? evHref(g.href) : null;   // valid, on-disk internal page?
      var extLink = linkHref ? null : (extUrl(ev) || thaiHolidayUrl(ev));   // else external: the school site, or a Thai holiday reference (0142)
      var owed = !linkHref && !extLink && ev.aud !== 'holiday' && !ev.nopage;   // pageless + page owed -> pill + gate
      return { dates: dates, next: dates[0], ev: ev, feat: feat, href: linkHref || extLink, ext: !!extLink, owed: owed, featured: !!feat };
    }).filter(function (c) { return c.next; });
    // Chronological by next date, with NOTHING allowed to jump the queue (Trevor
    // 2026-08-18): featuredEvents supplies title/blurb/go via the overlay and pin:true is
    // retired, so no data row can reorder the feed. Returns 0 on equal dates -- a proper
    // three-way compare, not the old `? -1 : 1`, which reported "greater" for two equal
    // dates and left same-day cards (three of them on 18 Aug alone) ordered by the sort's
    // internals rather than by intent. With 0 the sort is stable and ties fall back to
    // data.js row order -- which pull-events.py sort_events() emits as (pe, date, title),
    // so same-day cards read ALPHABETICALLY BY TITLE, not in sheet row order. That is the
    // tiebreak: deterministic and reproducible from the data, not from the sort internals.
    function cuCompare(a, b) {
      return a.next < b.next ? -1 : a.next > b.next ? 1 : 0;
    }
    console.assert(cuCompare({ next: '2026-08-18' }, { next: '2026-08-24' }) < 0, 'cuCompare: earlier card leads');
    console.assert(cuCompare({ next: '2026-08-24' }, { next: '2026-08-18' }) > 0, 'cuCompare: later card follows');
    console.assert(cuCompare({ next: '2026-08-18' }, { next: '2026-08-18' }) === 0, 'cuCompare: same date ties, so the stable sort keeps sheet order');
    cuCards.sort(cuCompare);

    // #cu-more keeps its default "Full calendar ->" label, always. The old "+N more"
    // rewrite counted the cards the cap had HIDDEN; with the cap gone nothing inside the
    // window is ever hidden, so a count would be a lie. The link itself stays (the band
    // always links out -- the rest of the year lives on the calendar page).

    if (!cuCards.length) {
      agenda.innerHTML = '<p class="ev-empty">Nothing coming up in the next few weeks. ' +
        '<a href="' + ROOT + 'calendar/">See the whole year</a>.</p>';
    } else {
      agenda.innerHTML = cuCards.map(function (c) {
        var title = c.feat ? c.feat.title : c.ev.title;
        // 0132 (Trevor, relay #53): a holiday rotating into Coming up says what it means,
        // the same words the week strip uses. Holiday rows carry an empty sub, so without
        // this the card was the one surface that showed a closure day and said nothing.
        // Never overrides an editorial blurb or a sub the row already carries.
        var blurb = c.feat ? c.feat.blurb : (c.ev.sub || (noSchoolNote(c.ev) ? 'No school for children' : ''));
        var when = '<span class="when">' + cuLabel(c.dates, true) + '</span>';
        var body = blurb ? '<p>' + blurb + '</p>' : '';
        if (c.href) {
          // 0143: the VISIBLE label names the real destination too. 0142 routed all three
          // aria-labels through extSiteLabel() and missed this one, the only outward label a
          // sighted family actually reads, so a card pointing at thaiembassy.com still said
          // "On the school site". ponytail: the shared predicate is the guard, not this line;
          // a fourth destination means extending isElcUrl's callers, never re-hardcoding here.
          var go = c.feat ? c.feat.go : (c.ext ? (isElcUrl(c.href) ? 'On the school site' : (isFormUrl(c.href) ? 'Registration page' : 'Thai public holidays')) : 'See details');
          // 0225: a comunita card deep-links to ITS OWN block on community/, whose cards
          // carry id="ev-<date>". The fragment is DERIVED from the row date at both ends,
          // so it is never typed in the sheet, never sits inside a SHEET-OWNED fence, and
          // needs no widening of check-data-hrefs.mjs's bare-dir href grammar. A fragment
          // landing on a page with no such id is an inert no-op, not a broken link.
          var frag = (!c.ext && commHref(c.ev)) ? '#ev-' + c.ev.date : '';   // 0277: no fragment on a row with its own page
          return '<a class="tile ev-card ev-link" href="' + c.href + frag + '"' + (c.ext ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' +
            escAttr(title) + ', ' + cuLabel(c.dates, false) + (c.ext ? ' · on ' + extSiteLabel(c.href) : ' · event page') + '">' +
            when + '<h3>' + title + '</h3>' + body +
            '<span class="go">' + go + ' <span class="arw">&rarr;</span></span></a>';
        }
        // Inert card: no page to link to. Owed pages carry the honest "coming soon" pill;
        // holidays and deliberately-pageless rows (nopage) do not. 0112: a comunita row
        // is Payal + Sarah's while the programme is held, so its pill names the date
        // instead; once published it reverts to "Page coming soon". Non-comunita owed
        // rows (Open Evening, PTC) are Trevor's and keep "Page coming soon" throughout.
        var pill = c.ev.comunita && dueLive && PROG.dueShort ? PROG.dueShort : 'Page coming soon';
        return '<div class="tile ev-card ev-inert">' + when + '<h3>' + title + '</h3>' + body +
          (c.owed ? '<span class="soon">' + pill + '</span>' : '') + '</div>';
      }).join('');
    }

    // The single bundled "Parent workshops" card (issue 0079) is retired (Trevor
    // 2026-08-05): windowed workshops now ride the band above as individual cards.
    // The community page keeps the standing full-year "workshops live here" promise.
  }

  // Calendar page agenda (#cal-agenda): FOLLOWS the month the grid shows (relay #5
  // Adam + #12 Trevor, issues 0073/0075). The current month keeps the two
  // forward-looking buckets from P4 pass A: "On this month" (today through
  // month-end) then "Later this term" (month-end through the next term close),
  // with events past the term close folded into the honest "And N more across the
  // year" line. Any OTHER month, past or future, lists ALL of that month's events
  // under a "Month Year" head: a month view tells the truth about its month
  // (Trevor 2026-07-27), so a past month shows what happened. Every date chip
  // carries its month (#5: rows read as dates, not bare day numbers). The grid's
  // prev/next arrows re-render this agenda through renderCalAgenda.
  var calAgenda = document.getElementById('cal-agenda');
  var renderCalAgenda = null;
  if (calAgenda && P.calendarEvents) {
    var shareUrl = location.origin + location.pathname;   // the calendar page itself (F10)
    // 0064: a Purple Elephant page carries data-pe on the mount, so the agenda reads the
    // filtered peEvents; the main calendar (no data-pe) reads calendarEvents unchanged.
    var agPe = calAgenda.getAttribute('data-pe');
    var agSrc = calSurfaceRows(P, agPe);   // 0071 split, campus-scoped by 0255
    var agEvs = agSrc.slice().sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var agToday0 = new Date(bkkToday + 'T00:00:00Z');
    var agCurY = agToday0.getUTCFullYear(), agCurM = agToday0.getUTCMonth();
    var agTermEnd = termEnd(agEvs, bkkToday);   // next term close (else +120d); bounds "later this term"
    // One agenda row, shared by both views (plan 1.2/1.3: linked title + the event
    // page becomes the share target; ext rows open the school site in a new tab).
    var agRow = function (e) {
      var cHref = commHref(e) || evHref(e.href);   // 0272: comunita rows deep-link to their card
      var cExt = cHref ? null : (extUrl(e) || thaiHolidayUrl(e));   // the school site, or a Thai holiday reference (0142)
      var inner = '<div class="et">' + e.title + '</div><div class="es">' + e.sub + '</div>';
      return '<div class="ev-row"><span class="dte' + (e.date === bkkToday ? ' today' : '') + '">' +
        agWhen(e) + '</span>' +
        '<div class="ev-main">' + ((cHref || cExt) ? '<a class="ev-link" href="' + (cHref || cExt) + '"' + (cExt ? ' target="_blank" rel="noopener"' : '') + ' aria-label="' + escAttr(e.title) + (cExt ? ' · on ' + extSiteLabel(cExt) : ' · event page') + '">' + inner + '</a>' : inner) + '</div>' +
        calActions(e.date, e.title, e.sub, e.href, e.until, cHref ? new URL(cHref, location.href).href : (cExt || shareUrl), e.time, e.venue) + '</div>';
    };
    renderCalAgenda = function (y, m) {
      if (y === agCurY && m === agCurM) {
        // Current month: forward-looking, exactly the P4 pass-A shape.
        var buckets = [
          { h: 'On this month', cls: 'wk', rows: [] },
          { h: 'Later this term', cls: 'wk next', rows: [] }
        ];
        var beyondTerm = 0;
        agEvs.forEach(function (e) {
          var end = (e.until && e.until >= e.date) ? e.until : e.date;
          if (end < bkkToday) return;       /* running events stay through their final day */
          if (e.date > agTermEnd) { beyondTerm++; return; }   /* next term and beyond: counted, not listed here */
          buckets[agendaBucket(e.date < bkkToday ? bkkToday : e.date, bkkToday)].rows.push(agRow(e));
        });
        /* Keep the agenda column readable: cap "Later this term" at 12 rows; fold the cap
           overflow AND the beyond-term events into one honest line pointing at the grid. */
        var laterShown = buckets[1].rows.length;
        var hidden = beyondTerm + Math.max(0, laterShown - 12);
        if (laterShown > 12) buckets[1].rows = buckets[1].rows.slice(0, 12);
        if (hidden > 0) buckets[1].rows.push('<div class="cal-note mono">And ' + hidden + ' more across the year: use the month grid above.</div>');
        calAgenda.innerHTML = buckets.filter(function (g) { return g.rows.length; })
          .map(function (g) { return '<div class="' + g.cls + '">' + g.h + '</div>' + g.rows.join(''); }).join('');
        return;
      }
      // Any other month: everything in it, oldest first, or an honest empty line.
      var mKey = y + '-' + pad(m + 1);
      var mRows = agEvs.filter(function (e) {
        var end = (e.until && e.until >= e.date) ? e.until : e.date;
        return e.date.slice(0, 7) <= mKey && end.slice(0, 7) >= mKey;
      }).map(agRow);
      calAgenda.innerHTML = '<div class="wk">' + CAL_MONTHS[m] + ' ' + y + '</div>' +
        (mRows.length ? mRows.join('')
          : '<div class="cal-note mono">Nothing on the calendar in ' + CAL_MONTHS[m] + ' ' + y + '.</div>');
    };
    renderCalAgenda(agCurY, agCurM);
  }

  // Calendar month grid (#cal-grid, calendar page; P4 pass A: moved here from an inline
  // page script so it shares bkkToday + evHref and rides `node --check` + the SW SHELL,
  // not an ungated inline <script>). Audience-coloured dots (aud), up to 3 + "+N"; each
  // event day is a real <button> (accessible name); a dialog popover lists that day's
  // events, each a link to its page (or plain text when pageless). Interaction: hover
  // preview (hover-capable devices), click / Enter / Space open, Esc close + focus
  // return, tap-outside close. Single event with a page navigates; otherwise the
  // popover opens so the day's detail is always reachable.
  var calGrid = document.getElementById('cal-grid');
  if (calGrid && P.calendarEvents) {
    // Sunday-first (relay #16, Trevor 2026-07-27): one convention across the home
    // week strip, this grid and the print sheet (which was already Sunday-first).
    var CAL_DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var AUD_CLASS = { parent: 'parent', child: 'child', holiday: 'holiday' };
    // 0064: PE page filters peEvents via data-pe on the grid mount; main calendar unchanged.
    var gridPe = calGrid.getAttribute('data-pe');
    var gridSrc = calSurfaceRows(P, gridPe);   // 0071 split, campus-scoped by 0255
    var calByDate = expandByDate(gridSrc);   // 0114: multi-day rows mark every day they cover
    var calToday = new Date(bkkToday + 'T00:00:00Z');
    function calUtc(y, m, d) { return new Date(Date.UTC(y, m, d)); }
    function calIso(d) { return d.toISOString().slice(0, 10); }
    function dotClass(ev) { return 'ev' + (AUD_CLASS[ev.aud] ? ' ' + AUD_CLASS[ev.aud] : (ev.type === 'gold' ? ' gold' : '')); }

    calGrid.style.position = 'relative';   // positioning context for the absolute popover
    var calTitle = document.getElementById('cal-title');
    if (calTitle) calTitle.setAttribute('aria-live', 'polite');
    var view = { y: calToday.getUTCFullYear(), m: calToday.getUTCMonth() };
    var pop = null, popCell = null;

    function closePop(returnFocus) {
      if (pop) { pop.remove(); pop = null; }
      document.body.classList.remove('sheet-open');   // 0057: restore the floating controls
      if (returnFocus && popCell) popCell.focus();
      popCell = null;
    }
    // Build one popover for a day; each event row links to its page or is plain text.
    function openPop(cell, iso, evs, focusIt) {
      if (pop && popCell === cell) { closePop(false); return; }
      closePop(false);
      var d = new Date(iso + 'T00:00:00Z');
      var head = CAL_DOWS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + FN_MONS[d.getUTCMonth()];
      var rows = evs.map(function (e) {
        var h = commHref(e) || evHref(e.href);   // 0272: comunita rows deep-link to their card
        // 0142: the popover only ever honoured internal pages, so an external row (and now a Thai
        // holiday reference) rendered dead here while the agenda beside it linked. Same rule now.
        var pExt = h ? null : (extUrl(e) || thaiHolidayUrl(e));
        var inner = '<span class="' + dotClass(e) + '"></span><span><span class="pt">' + e.title + '</span>' +
          (e.sub ? '<span class="ps">' + e.sub + '</span>' : '') + '</span>';
        if (h) return '<a class="pev" href="' + h + '">' + inner + '</a>';
        if (pExt) return '<a class="pev" href="' + pExt + '" target="_blank" rel="noopener" aria-label="' +
          escAttr(e.title) + ' · on ' + extSiteLabel(pExt) + '">' + inner + '</a>';
        return '<div class="pev">' + inner + '</div>';
      }).join('');
      pop = document.createElement('div');
      pop.className = 'cal-pop';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', head);
      pop.setAttribute('tabindex', '-1');
      pop.innerHTML = '<div class="pop-d">' + head + '</div>' + rows;
      calGrid.appendChild(pop);
      // Edge clamp: keep the popover inside the grid horizontally.
      var maxLeft = calGrid.clientWidth - pop.offsetWidth;
      var left = Math.max(0, Math.min(cell.offsetLeft, maxLeft));
      pop.style.left = left + 'px';
      pop.style.top = (cell.offsetTop + cell.offsetHeight + 4) + 'px';
      popCell = cell;
      // 0057: on mobile the popover is a bottom sheet, and the fixed feedback FAB +
      // project-window pill float over it (z-index). Flag the open sheet so app.css
      // hides those controls under 720px; desktop (anchored card) is unaffected because
      // the hide rule is mobile-scoped.
      document.body.classList.add('sheet-open');
      // Move focus into the dialog (tabindex -1): a screen reader announces the date
      // label, and the user tabs through the event links, then Esc returns to the cell.
      // Focusing the container (not the first row) is robust when a row is a pageless
      // non-interactive div. Hover-preview passes focusIt=false so it never steals focus.
      if (focusIt) pop.focus();
    }

    function renderMonth() {
      closePop(false);
      if (calTitle) calTitle.textContent = CAL_MONTHS[view.m] + ' ' + view.y;
      var lead = calUtc(view.y, view.m, 1).getUTCDay();   // Sunday-first lead-in
      var days = calUtc(view.y, view.m + 1, 0).getUTCDate();
      var total = Math.ceil((lead + days) / 7) * 7;
      var html = CAL_DOWS.map(function (d) { return '<div class="cal-dow">' + d + '</div>'; }).join('');
      for (var i = 0; i < total; i++) {
        var cd = calUtc(view.y, view.m, i - lead + 1);
        var inMonth = cd.getUTCMonth() === view.m;
        var key = calIso(cd);
        var evs = inMonth ? (calByDate[key] || []) : [];
        var isToday = inMonth && key === bkkToday;
        var num = cd.getUTCDate();
        if (!evs.length) {
          html += '<div class="cal-cell' + (inMonth ? '' : ' mut') + (isToday ? ' today' : '') + '">' + num + '</div>';
          continue;
        }
        var dots = evs.slice(0, 3).map(function (e) { return '<span class="' + dotClass(e) + '"></span>'; }).join('');
        var more = evs.length > 3 ? '<span class="more">+' + (evs.length - 3) + '</span>' : '';
        // Mobile presence marker (0056): a multi-event day collapses in the grid to one
        // neutral dot + a count, because the shaped-dot taxonomy is too fine to read in a
        // phone-width cell. Emitted for every viewport; app.css shows the taxonomy on
        // desktop and swaps to this marker under 720px (a CSS :has() gate, so desktop
        // markup is untouched). Single-event days keep their one shaped dot on both. Both
        // nodes are aria-hidden: the button aria-label already states the event count.
        var presence = evs.length > 1
          ? '<span class="pdot" aria-hidden="true"></span><span class="pcount" aria-hidden="true">·' + evs.length + '</span>'
          : '';
        // 0114 (Debra): a closure day SAYS so. The accessible name (and desktop hover
        // title) reads "14 October, no school"; no visible text in the cell (a 44px
        // square at 375px; making it fit is 0087's design call).
        // 0132: through noSchoolNote(), not a blanket aud check. The blanket version said
        // "no school" for Visakha Bucha, whose own sub says children ARE in: the strip has
        // refused that since 0120 and this cell was still announcing it to a screen reader.
        var noSchool = evs.some(noSchoolNote);
        var label = num + ' ' + CAL_MONTHS[view.m] + ', ' + (noSchool ? 'no school'
          : evs.length + (evs.length === 1 ? ' event' : ' events'));
        html += '<button type="button" class="cal-cell has' + (isToday ? ' today' : '') +
          '" data-iso="' + key + '" aria-haspopup="dialog" aria-label="' + escAttr(label) + '"' +
          (noSchool ? ' title="' + escAttr(label) + '"' : '') + '>' +
          num + '<span class="evs">' + dots + more + presence + '</span></button>';
      }
      calGrid.innerHTML = html;
      // Relay #5/#12: the agenda column follows the grid, so the arrows move both.
      if (renderCalAgenda) renderCalAgenda(view.y, view.m);
    }

    // Relay #17 (Trevor 2026-07-28): on touch, tapping a day ALWAYS opens the day sheet.
    // The single-event navigate shortcut survives only where hover does, because there the
    // hover preview has already shown the day and the click is a second, deliberate act.
    // On a phone the tap is the only interaction, so the shortcut jumped a family straight
    // off the calendar with nothing shown in between. One flag, read by both listeners.
    var calHover = !!(window.matchMedia && window.matchMedia('(hover:hover)').matches);

    // One delegated click: single-event-with-page navigates (hover devices only, #17);
    // otherwise open the popover.
    calGrid.addEventListener('click', function (e) {
      var cell = e.target.closest('.cal-cell.has');
      if (!cell || !calGrid.contains(cell)) return;
      var iso = cell.getAttribute('data-iso');
      var evs = calByDate[iso] || [];
      if (calHover && evs.length === 1) {
        var h = evHref(evs[0].href);
        if (h) { location.href = h; return; }
      }
      openPop(cell, iso, evs, true);   // click / Enter / Space: move focus into the dialog
    });
    // Hover preview on hover-capable devices only (touch opens on tap via click).
    if (calHover) {
      var hoverTimer = null;
      calGrid.addEventListener('mouseover', function (e) {
        var cell = e.target.closest('.cal-cell.has');
        if (!cell) return;
        clearTimeout(hoverTimer);
        openPop(cell, cell.getAttribute('data-iso'), calByDate[cell.getAttribute('data-iso')] || [], false);
      });
      calGrid.addEventListener('mouseleave', function () {
        hoverTimer = setTimeout(function () { closePop(false); }, 150);
      });
    }
    // Keyboard: Esc closes and returns focus to the day cell.
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(true); });
    // Tap / click outside the popover and its cell closes it.
    document.addEventListener('click', function (e) {
      if (!pop) return;
      if (pop.contains(e.target) || (popCell && popCell.contains(e.target))) return;
      closePop(false);
    });

    var calPrev = document.getElementById('cal-prev');
    var calNext = document.getElementById('cal-next');
    if (calPrev) calPrev.onclick = function () { view.m--; if (view.m < 0) { view.m = 11; view.y--; } renderMonth(); };
    if (calNext) calNext.onclick = function () { view.m++; if (view.m > 11) { view.m = 0; view.y++; } renderMonth(); };
    renderMonth();
  }

  // Year calendar sheet (calendar/print/ + purple-elephant/*/print/, issue 0046). The
  // whole academic year on one A4, matching the City School PDF (colour + shape by
  // audience). render.js EMITS the month grid + dated key into #print-list; the
  // masthead, subscribe strip, legend + footnote are static in the page HTML (styled
  // .yc-* in app.css). The source dataset is chosen by #print-list[data-cal-source]:
  // "city" -> calendarEvents; "pe-thonglor"/"pe-samakee" -> peEvents filtered by pe.
  // Range picking (0058) is retired: the sheet is always the full year, like the PDF.
  var printList = document.getElementById('print-list');
  if (printList) {
    var calSrc = printList.getAttribute('data-cal-source') || 'city';
    var calRows = calSrc === 'city'
      ? (P.calendarEvents || [])
      : (P.peEvents || []).filter(function (e) { return e.pe === (calSrc === 'pe-samakee' ? 'samakee' : 'thonglor'); });

    // Print sheet = key dates only. Workshops + parent socials stay on the live
    // calendar and the subscribe feed (build-api.mjs, filtered for homeonly rows only), off the printed
    // fridge sheet so it fits one page (0065 density; Trevor 2026-07-21). cat is the
    // SSOT's own human-set field, so Sarah tunes what prints by setting it in the sheet
    // (no title-matching here: the ingest does zero inference, 2026-07-20 decision).
    var PRINT_SKIP = { workshop: 1, social: 1 };
    var printKeep = function (e) { return !PRINT_SKIP[e.cat] && !e.homeonly; };   // homeonly: issue 0288
    calRows = calRows.filter(printKeep);
    console.assert([{ cat: 'workshop' }, { cat: 'holiday' }, { cat: 'social' }, { cat: 'event' }, { cat: 'event', homeonly: true }]
      .filter(printKeep).length === 2, 'print sheet: drops workshop + social, keeps the rest');

    // Category glyph + label. Grayscale-safe: the shape carries meaning without
    // colour, so the key survives a black-and-white print (WCAG 1.4.1 precedent).
    //
    // ONE SHAPE SYSTEM ACROSS PAPER AND SCREEN. The paper key used to invert the
    // screen's: a filled circle meant holiday here and parent event on the calendar
    // page, and a diamond meant conferences here and children-only there. A family
    // who pinned the sheet to the fridge and then opened the calendar met two
    // contradictory symbol systems for the same year. The screen convention wins
    // (it is what families see most, and it is the WCAG shape system taught on every
    // dot surface), so the three audiences read the same on both:
    //   ○ ring = no school · ● filled circle = parents · ◆ diamond = children only.
    // Paper carries two splits the screen does not, because the printed key has room
    // for them: a staff day inside "no school" and conferences inside "parents". Those
    // two take shapes the screen never uses (▲ and ■), so they cannot invert anything.
    // The glyph set is deliberately the five characters that already printed here: a
    // fridge sheet is the one surface where a missing glyph is unrecoverable.
    // The console.asserts under the key hold this; do not reassign a shape past them.
    var YC_CAT = {
      H:  { glyph: '○', label: 'Holiday, school closed' },
      PD: { glyph: '▲', label: 'Staff day, no children' },
      PT: { glyph: '■', label: 'Parent-teacher conferences' },
      SE: { glyph: '●', label: 'School event, parents invited' },
      SC: { glyph: '◆', label: 'For children, parents not expected' }
    };
    // The shapes the calendar page and week strip already teach (app.css aud block).
    var YC_SHARED = { '○': 'holiday', '●': 'parent', '◆': 'child' };
    var YC_PREC = { H: 5, PT: 4, PD: 3, SC: 2, SE: 1 };   // category that wins a shared day cell
    function ycTxt(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

    // Derive the sheet category from the SSOT row: aud is the spine (holiday/parent/
    // child); two title splits carve the no-children days into staff/PD days and
    // parent-teacher conferences, to match the PDF's audience key.
    // ponytail: keyword heuristic on the holiday split; upgrade path = an explicit
    // category column on the SSOT sheet (then this collapses to a field read).
    function ycCat(e) {
      if (/parent[\s-]*teacher conference/i.test(e.title || '')) return 'PT';
      if (e.aud === 'holiday') {
        return /staff (training|day)|in[\s-]?service|professional development|pd day/i.test((e.title || '') + ' ' + (e.sub || '')) ? 'PD' : 'H';
      }
      return e.aud === 'child' ? 'SC' : 'SE';
    }

    // 12 months from the academic-year start (data-driven; rolls forward each year).
    var AY0 = (P.academicYear && P.academicYear.start) || '2026-08-01';
    var ayY = parseInt(AY0.slice(0, 4), 10), ayStartM = parseInt(AY0.slice(5, 7), 10) - 1;
    var YCM = [];
    for (var ycm = 0; ycm < 12; ycm++) {
      var mm = (ayStartM + ycm) % 12, yy = ayY + Math.floor((ayStartM + ycm) / 12);
      YCM.push({ mi: mm, y: yy, name: CAL_MONTHS[mm] });
    }

    // Paint every day a row touches into a "year-month" -> {day: cat} map. Multi-day
    // rows expand across their until (crossing month/year boundaries); a higher-
    // precedence category wins a shared cell (a holiday over an event on the same day).
    var ycDayMap = {};
    calRows.forEach(function (e) {
      var cat = ycCat(e), cur = new Date(e.date + 'T00:00:00Z');
      var end = e.until ? new Date(e.until + 'T00:00:00Z') : new Date(cur);
      for (; cur <= end; cur.setUTCDate(cur.getUTCDate() + 1)) {
        if (skipsDay(e, cur)) continue;
        var mk = cur.getUTCFullYear() + '-' + cur.getUTCMonth(), day = cur.getUTCDate();
        var bucket = ycDayMap[mk] || (ycDayMap[mk] = {});
        if (!bucket[day] || YC_PREC[cat] > YC_PREC[bucket[day]]) bucket[day] = cat;
      }
    });

    function ycMonthCells(M) {
      var dim = new Date(Date.UTC(M.y, M.mi + 1, 0)).getUTCDate();
      var firstDow = new Date(Date.UTC(M.y, M.mi, 1)).getUTCDay();
      var dc = ycDayMap[M.y + '-' + M.mi] || {}, h = '';
      ['S', 'M', 'T', 'W', 'TH', 'F', 'S'].forEach(function (x) { h += '<i class="yc-dow">' + x + '</i>'; });
      for (var b = 0; b < firstDow; b++) h += '<i class="yc-d yc-e"></i>';
      for (var day = 1; day <= dim; day++) {
        var cat = dc[day];
        h += '<i class="yc-d' + (cat ? ' yc-c yc-c-' + cat : '') + '">' + day + '</i>';
      }
      return '<div class="yc-cells">' + h + '</div>';
    }

    // Key day label from the real row: single "12", same-month range "12-16" (en-dash),
    // cross-month "26 Jul to 7 Aug" (house idiom: "to", never an em-dash).
    function ycKeyDay(e) {
      var s = new Date(e.date + 'T00:00:00Z'), sd = s.getUTCDate();
      if (!e.until) return String(sd);
      var u = new Date(e.until + 'T00:00:00Z');
      if (u.getUTCMonth() === s.getUTCMonth() && u.getUTCFullYear() === s.getUTCFullYear()) return sd + '–' + u.getUTCDate();
      return sd + ' ' + FN_MONS[s.getUTCMonth()] + ' to ' + u.getUTCDate() + ' ' + FN_MONS[u.getUTCMonth()];
    }

    // Original layout, restored (Trevor 2026-08-05: the per-month and beside-the-grid
    // passes both read messy): month grids in one block on top, dated key grouped
    // per month at the bottom of the sheet.
    var ycMonthsHTML = '<div class="yc-months">' + YCM.map(function (M) {
      return '<div class="yc-mini"><div class="yc-mn">' + M.name + '</div>' + ycMonthCells(M) + '</div>';
    }).join('') + '</div>';
    var ycKeysHTML = '<div class="yc-keys">' + YCM.map(function (M) {
      var rows = calRows.filter(function (e) {
        var s = new Date(e.date + 'T00:00:00Z');
        return s.getUTCMonth() === M.mi && s.getUTCFullYear() === M.y;
      });
      if (!rows.length) return '';
      return '<div class="yc-kgm"><div class="yc-km">' + M.name + '</div>' + rows.map(function (e) {
        var cat = ycCat(e);
        return '<div class="yc-kr"><span class="yc-kd">' + ycKeyDay(e) + '</span>' +
          '<b class="yc-kgl yc-g-' + cat + '">' + YC_CAT[cat].glyph + '</b>' +
          '<span class="yc-kt">' + ycTxt(e.title) + '</span></div>';
      }).join('') + '</div>';
    }).join('') + '</div>';

    if (calRows.length) printList.innerHTML = ycMonthsHTML + ycKeysHTML;   // else the static no-JS fallback stands
    var pLabel = document.getElementById('print-range-label');
    if (pLabel) pLabel.textContent = ayY + '–' + (ayY + 1);
    var pStamp = document.getElementById('print-stamp');
    if (pStamp) pStamp.textContent = 'printed ' + fmtDMY(bkkToday);

    // self-check (ponytail): the classifier + day label are the load-bearing logic.
    console.assert(ycCat({ aud: 'holiday', title: 'The Queen Mother’s Birthday Holiday' }) === 'H', 'ycCat: public holiday -> H');
    console.assert(ycCat({ aud: 'holiday', title: 'No school for children (staff training day)' }) === 'PD', 'ycCat: staff training -> PD');
    console.assert(ycCat({ aud: 'parent', title: 'Parent Teacher Conferences (Progress)' }) === 'PT', 'ycCat: conferences -> PT');
    console.assert(ycCat({ aud: 'parent', title: 'K1 Information session' }) === 'SE', 'ycCat: parent event -> SE');
    console.assert(ycCat({ aud: 'child', title: 'K1 first day of school' }) === 'SC', 'ycCat: children-only -> SC');
    // The paper key must never invert the screen again: each aud prints the shape the
    // calendar page teaches for it, and the two paper-only splits stay off those shapes.
    console.assert(YC_SHARED[YC_CAT[ycCat({ aud: 'holiday', title: 'Songkran' })].glyph] === 'holiday'
      && YC_SHARED[YC_CAT[ycCat({ aud: 'parent', title: 'Coffee morning' })].glyph] === 'parent'
      && YC_SHARED[YC_CAT[ycCat({ aud: 'child', title: 'Sports day' })].glyph] === 'child',
      'print key: each aud prints the shape the screen teaches for it');
    console.assert(!YC_SHARED[YC_CAT.PD.glyph] && !YC_SHARED[YC_CAT.PT.glyph],
      'print key: the paper-only splits must not reuse a screen shape');
    console.assert(ycKeyDay({ date: '2026-10-12', until: '2026-10-16' }) === '12–16', 'ycKeyDay: same-month range');
    console.assert(ycKeyDay({ date: '2026-12-21', until: '2027-01-09' }) === '21 Dec to 9 Jan', 'ycKeyDay: cross-month range');
  }

  // Subscribe control (ADR-0006, superseded-for-launch by issue 0077). The UI was peeled
  // off every calendar page on 2026-08-03, so NO [data-subscribe] mount ships today and
  // this block is dormant, not dead: the feeds still build each deploy. Re-flip = restore
  // a mount in the page HTML + set PORTAL.subscribeLive true; this wires Apple (webcal),
  // Google (add by URL) and a visible https line for any other app, every URL derived
  // from THIS page's own origin + depth at render time, no host ever hardcoded.
  var subMounts = document.querySelectorAll('[data-subscribe]');
  if (subMounts.length && P.subscribeLive) {
    subMounts.forEach(function (el) {
      var feedUrl = new URL(ROOT + 'api/v1/' + el.getAttribute('data-subscribe'), location.href).href;
      if (feedUrl.indexOf('https:') !== 0) return;   // webcal needs https; a local preview keeps the mock
      var webcal = 'webcal:' + feedUrl.slice('https:'.length);
      var gcal = 'https://calendar.google.com/calendar/render?cid=' + encodeURIComponent(feedUrl);
      el.innerHTML =
        '<a class="btn purple sm" href="' + escAttr(webcal) + '">Subscribe in Apple Calendar</a> ' +
        '<a class="btn purple sm" target="_blank" rel="noopener" href="' + escAttr(gcal) + '">Subscribe in Google Calendar</a>';
      var urlLine = document.createElement('p');
      urlLine.className = 'cal-note mono';
      urlLine.textContent = 'Any other calendar app: subscribe to ' + feedUrl;
      el.parentNode.insertBefore(urlLine, el.nextSibling);
    });
  }

  // Sport rows + status pills (home sport tile). status vocab: open | soon |
  // waitlist | full (sprint 3 F5). Each value maps straight to a .status.<value>
  // class + its label, so waitlist/full need no code branch here.
  // (app.css styles .status.open/.soon; waitlist/full would render as unstyled
  // pills, visible and honest, if data ever ships them. No rules until then.)
  var grid = document.getElementById('sport-grid');
  if (grid && P.sports) {
    grid.innerHTML = P.sports.map(function (s) {
      return '<div class="sport-row"><span class="n">' + s.name + '</span>' +
        '<span class="status ' + s.status + '">' + s.label + '</span></div>';
    }).join('');
  }
  var note = document.getElementById('sport-note');
  if (note && P.sportNote) note.textContent = P.sportNote;

  // Sport open count (activities page foot): folded from activities/index.html
  // under the mount-gate contract (sprint-2 H5).
  var openCount = document.getElementById('sport-open-count');
  if (openCount && P.sports) {
    var openN = P.sports.filter(function (s) { return s.status === 'open'; }).length;
    var NUM_WORDS = ['None', 'One', 'Two', 'Three', 'Four', 'Five'];
    openCount.textContent = (NUM_WORDS[openN] || openN) + ' open now';
  }

  // Policy doc groups (policies page). href:null = no real document yet
  // (issue 0016): unlinked row, "Coming" status, no download arrow. A due
  // badge renders only when data.js marks the doc with `due`.
  var groups = document.getElementById('doc-groups');
  if (groups && P.docs) {
    var order = [], byGroup = {};
    P.docs.forEach(function (d) {
      if (!byGroup[d.group]) { byGroup[d.group] = []; order.push(d.group); }
      byGroup[d.group].push(d);
    });
    var ARW = '<svg class="dl" viewBox="0 0 24 24"><path d="M12 3v12M7 11l5 5 5-5M5 20h14"/></svg>';
    groups.innerHTML = order.map(function (g) {
      var rows = byGroup[g].map(function (d) {
        // Freshness stamp (F6) rides the sub line; the operative rule (F7) is a
        // second sub line. Both are honest-only and set from real registry truth.
        var reviewed = d.reviewed ? ' <span class="mono">' + fmtReviewed(d.reviewed) + '</span>' : '';
        var inner = ic(d.kind) +
          '<div class="meta"><div class="nm">' + d.name + '</div>' +
            '<div class="sub">' + d.sub + reviewed + '</div>' +
            (d.rule ? '<div class="sub">In short: ' + d.rule + '</div>' : '') +
          '</div>' +
          '<div class="rt">' +
            (d.due ? '<span class="live"><span class="dot"></span>' + d.due + '</span>' : '') +
            (d.href ? '<span class="tag">' + d.tag + '</span>' + ARW
                    : '<span class="status soon">Coming</span>') +
          '</div>';
        return d.href
          ? '<a class="doc-row" href="' + d.href + '">' + inner + '</a>'
          : '<div class="doc-row">' + inner + '</div>';
      }).join('');
      return '<div class="section">' +
        '<div class="sec-eyebrow"><span class="eyebrow">' + g + '</span><span class="ln"></span></div>' +
        '<div class="doc-list">' + rows + '</div></div>';
    }).join('');
  }

  // Hopes and Wishes / PTC booking cards (issue 0043, plan 2026-07-16). Mount-gated
  // on #team-cards (year sections) + #team-jump (anchor strip). Class-keyed and
  // null-degrading (rule 6): no bookingUrl -> "Booking link coming" (never href="#"),
  // no photo -> initials placeholder, no bio -> "coming" line. Booking is LINK-OUT
  // only (rule 1); no embed. Open/dormant derives from ptc.dates, no manual flag.
  //
  // KISS MODE (issue 0078, 2026-08-03; booking cell restored 2026-08-11 per Trevor):
  // the mount carrying data-faces renders the same class-keyed cards with bios OMITTED
  // and drops the demo card (a booking walkthrough is meaningless with no booking on
  // the page). The Book cell itself is NOT omitted: real per-teacher links (sheet
  // pull, 2026-08-11) now render for every class, Dove sharing one combined link.
  // classes[] keeps every bio untouched in data.js, so a full KISS reversal is still
  // just deleting the data-faces attribute from the page HTML. No data, CSS or
  // renderer rebuild.
  var teamMount = document.getElementById('team-cards');
  if (teamMount && P.ptc && P.classes) {
    var facesOnly = teamMount.hasAttribute('data-faces');
    // 'Dove' sits LAST, after Y6 (Trevor 2026-08-07, overriding a first draft that led
    // with it as the youngest). Matches the information-sessions filter strip, which already
    // ends on Dove. No YEAR_LABEL entry on purpose: the fallback renders the year key and
    // "Dove" is already the whole name. The Dove Centre folded into the City School
    // 2026-07-15, so no campus label either.
    var YEAR_ORDER = ['demo', 'K1', 'K2', 'Y1', 'Y2', 'Y3', 'Y4', 'Y5', 'Y6', 'Dove'];
    var YEAR_LABEL = { demo: 'See how it works', K1: 'Kindergarten 1', K2: 'Kindergarten 2',
      Y1: 'Year 1', Y2: 'Year 2', Y3: 'Year 3', Y4: 'Year 4', Y5: 'Year 5', Y6: 'Year 6' };
    // Booking open while today <= the last PTC date; dormant after. Pure + assertable.
    function ptcOpen(dates, todayISO) {
      if (!dates || !dates.length) return false;
      return todayISO <= dates.map(function (d) { return d.date; }).sort().pop();
    }
    // live = open + a real link; coming = open + no link yet; closed = window past.
    function cardState(cls, open) { return !open ? 'closed' : (cls.bookingUrl ? 'live' : 'coming'); }
    function initials(name) {
      var w = String(name || '').trim().split(/\s+/);
      return (((w[0] || '?')[0]) + (w.length > 1 ? w[w.length - 1][0] : '')).toUpperCase();
    }
    console.assert(ptcOpen([{ date: '2026-08-17' }, { date: '2026-08-19' }, { date: '2026-08-18' }], '2026-08-15'), 'ptcOpen: open on the last day and before');
    console.assert(!ptcOpen([{ date: '2026-08-19' }], '2026-08-20'), 'ptcOpen: dormant after the last date');
    console.assert(cardState({ bookingUrl: 'x' }, true) === 'live' && cardState({}, true) === 'coming' && cardState({ bookingUrl: 'x' }, false) === 'closed', 'cardState: live / coming / closed');
    console.assert(initials('Kobus Roux') === 'KR' && initials('Athena') === 'A', 'initials: two names, then one');

    var ptcIsOpen = ptcOpen(P.ptc.dates, bkkToday);
    var byYear = {};
    P.classes.forEach(function (c) {
      if (facesOnly && c.year === 'demo') return;
      (byYear[c.year] = byYear[c.year] || []).push(c);
    });
    var years = YEAR_ORDER.filter(function (y) { return byYear[y]; });

    var jump = document.getElementById('team-jump');
    if (jump) {
      jump.innerHTML = years.map(function (y) {
        return '<a class="f" href="#y-' + y + '">' + (y === 'demo' ? 'Demo' : y) + '</a>';
      }).join('');
    }
    // Honest closed line when the window has passed (cards stay; Book turns off).
    // The `!facesOnly` skip is GONE (2026-08-11): it was right while faces mode showed
    // no Book cell, but the cards now carry real booking buttons, so suppressing this
    // left every card reading "Bookings closed" under a status line still offering to
    // book. One claim, one place.
    var ptcStatus = document.getElementById('ptc-status');
    if (ptcStatus && !ptcIsOpen) {
      ptcStatus.textContent = 'Bookings are closed. The next conferences are in October.';
    }

    function avatar(t) {
      return t.photo
        ? '<img class="headshot" src="' + ROOT + escAttr(t.photo) + '" alt="" width="48" height="48" loading="lazy">'
        : '<span class="hs-ph" aria-hidden="true">' + initials(t.name) + '</span>';
    }
    function teacherLine(t, faces) {
      var head = '<div class="tname">' + t.name +
        (t.role ? ' <span class="role">' + t.role + '</span>' : '') +
        (t.flag ? ' <span class="chip">' + t.flag + '</span>' : '') + '</div>';
      if (faces) return head;   // 0078: faces + names, no bio text
      return head +
        (t.bio ? '<p class="tbio">' + t.bio + '</p>' : '<p class="tbio none">A short introduction is on the way.</p>');
    }
    console.assert(teacherLine({ name: 'A B', bio: 'x' }, true).indexOf('tbio') === -1 &&
      teacherLine({ name: 'A B' }, true).indexOf('tbio') === -1,
      'teacherLine: faces mode emits no bio, present or absent (0078)');
    console.assert(teacherLine({ name: 'A B', bio: 'x' }, false).indexOf('tbio') > -1,
      'teacherLine: full mode still emits the bio');
    function bookCell(cls, state) {
      if (state === 'live') return '<a class="btn sm" target="_blank" rel="noopener" href="' + escAttr(cls.bookingUrl) + '" aria-label="Book a time with ' + escAttr(cls.class) + ', opens in a new tab">Book a time</a>';
      return '<span class="status soon">' + (state === 'closed' ? 'Bookings closed' : 'Booking link coming') + '</span>';
    }
    teamMount.innerHTML = years.map(function (y) {
      var cards = byYear[y].map(function (c) {
        var state = cardState(c, ptcIsOpen);
        var chips = (c.teachers.length > 1 ? '<span class="chip">Two teachers</span>' : '') +
          (c.campus ? '<span class="chip">' + c.campus + '</span>' : '') +
          (c.flag ? '<span class="chip">' + c.flag + '</span>' : '');
        return '<div class="doc-row team-card">' +
          '<span class="tc-faces">' + c.teachers.map(avatar).join('') + '</span>' +
          '<div class="meta"><div class="nm">' + c.class + (chips ? ' ' + chips : '') + '</div>' +
          c.teachers.map(function (t) { return teacherLine(t, facesOnly); }).join('') + '</div>' +
          '<div class="rt">' + bookCell(c, state) + '</div></div>';
      }).join('');
      return '<div class="section" id="y-' + y + '">' +
        '<div class="sec-eyebrow"><span class="eyebrow">' + (YEAR_LABEL[y] || y) + '</span><span class="ln"></span></div>' +
        '<div class="doc-list">' + cards + '</div></div>';
    }).join('');
  }

  // Information sessions (issue 0049, renamed 0227): one calendar-derived card per static cohort
  // wrapper. Dates stay single-copy in calendarEvents; the page adds no island.
  var coffeeMount = document.getElementById('coffee-cards');
  if (coffeeMount) {
    var COFFEE_IDS = { K1: 'k1', K2: 'k2', Y1: 'y1', Y2: 'y2', 'Y3 to Y6': 'y3-6', Dove: 'dove' };
    function validISODate(date) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return false;
      var parsed = new Date(date + 'T00:00:00Z');
      return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date;
    }
    // 0227's transitional legacy-href arm came out here once the pull landed the sheet's
    // renamed rows: one href, as it was before the page moved.
    function coffeeRows(events) {
      return (events || []).filter(function (e) { return e.href === 'information-sessions/'; })
        .slice().sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
    }
    function coffeeState(date, todayISO) {
      return date < todayISO ? 'past' : date === todayISO ? 'today' : 'upcoming';
    }
    function validHTTPS(href) {
      if (typeof href !== 'string' || !/^https:\/\//i.test(href)) return false;
      try {
        var url = new URL(href);
        return url.protocol === 'https:' && !!url.hostname;
      } catch (e) {
        return false;
      }
    }
    function validSlides(slides) {
      // == null: sheet-fed rows OMIT empty keys rather than carrying explicit nulls
      // (live bug 2026-08-05: all six cohorts failed validation over missing keys
      // while coffeeCard itself renders absent time/venue fine).
      if (slides == null) return true;
      if (!slides || typeof slides !== 'object' || Array.isArray(slides)) return false;
      var keys = Object.keys(slides);
      return keys.indexOf('href') > -1 && keys.every(function (key) { return key === 'href' || key === 'tag'; }) &&
        validHTTPS(slides.href) && (slides.tag === undefined || typeof slides.tag === 'string');
    }
    function coffeeValid(row) {
      return !!row && !!COFFEE_IDS[row.cohort] && validISODate(row.date) &&
        row.date >= '2026-08-01' && row.date <= '2027-07-31' &&
        (row.time == null || typeof row.time === 'string') &&
        (row.venue == null || typeof row.venue === 'string') &&
        validSlides(row.slides);
    }
    function coffeeSetValid(rows) {
      if (rows.length !== 6 || !rows.every(coffeeValid)) return false;
      var cohorts = rows.map(function (row) { return row.cohort; });
      return new Set(cohorts).size === 6 && Object.keys(COFFEE_IDS).every(function (cohort) {
        return cohorts.indexOf(cohort) > -1;
      });
    }
    function coffeeSlides(row, todayISO) {
      var state = coffeeState(row.date, todayISO);
      if (row.slides) {
        // 0227's deck-URL rewrite came out with the legacy href arm: column O carries the
        // moved paths now, so the sheet's value is used as it stands.
        var deck = String(row.slides.href);
        return '<a class="cm-slide" target="_blank" rel="noopener" href="' + escAttr(deck) + '">View ' + row.cohort + ' slides' + (row.slides.tag ? ' · ' + row.slides.tag : '') + '</a>';
      }
      if (state !== 'past') return '<p class="cm-slide-note">Slides will be added within 24 hours after the session.</p>';
      var due = isoPlusDays(row.date, 1);
      if (todayISO <= due) return '<p class="cm-slide-note">Slides are on their way. Expected by ' + fmtDMY(due) + '.</p>';
      // Past the due date with no deck: say nothing (Trevor 2026-08-26). The old
      // "Slides are not available yet, ask the school office" line turned a quiet gap
      // into a standing apology on a card that is otherwise complete. Dove is the one
      // row this applies to: it stays on the page with no deck (Trevor 2026-08-26).
      return '';
    }
    function coffeeCard(row) {
      var state = coffeeState(row.date, bkkToday);
      var date = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
      }).format(new Date(row.date + 'T00:00:00Z'));
      var stateLabel = state === 'today' ? 'Today' : state === 'past' ? 'Past session' : 'Upcoming';
      var slides = coffeeSlides(row, bkkToday);
      // Registration link (Sarah 2026-08-05): the Jotform URL rides the row's ext
      // field from the SSOT sheet. Upcoming/today only: a past session takes no sign-ups.
      var reg = state !== 'past' && validHTTPS(row.ext)
        ? '<a class="cm-slide" target="_blank" rel="noopener" href="' + escAttr(row.ext) + '">Register for this session</a>'
        : '';
      return '<div class="cm-card ' + state + '">' +
        '<span class="chip cm-cohort">' + row.cohort + '</span>' +
        '<span class="cm-state">' + stateLabel + '</span>' +
        '<div class="cm-date">' + date + '</div>' +
        '<dl class="cm-details"><div><dt>Place</dt><dd>' + (row.venue || 'To be confirmed') + '</dd></div></dl>' +
        (reg ? '<div class="cm-slides">' + reg + '</div>' : '') +
        '<div class="cm-slides">' + slides + '</div></div>';
    }

    console.assert(coffeeRows([
      { href: 'information-sessions/', date: '2026-08-24' },
      { href: 'calendar/', date: '2026-08-01' },
      { href: 'information-sessions/', date: '2026-08-17' }
    ]).map(function (e) { return e.date; }).join(',') === '2026-08-17,2026-08-24', 'coffeeRows: explicit date order');
    console.assert(coffeeState('2026-08-18', '2026-08-17') === 'upcoming' &&
      coffeeState('2026-08-17', '2026-08-17') === 'today' &&
      coffeeState('2026-08-16', '2026-08-17') === 'past', 'coffeeState: upcoming, today, past');
    console.assert(coffeeRows(P.calendarEvents).length === 6, 'coffeeRows: six information-session rows');
    console.assert(!validISODate('2026-02-30') && !validISODate('2026-99-99'), 'validISODate: malformed dates rejected');
    var plantedCoffeeRow = {
      href: 'information-sessions/', cohort: 'K1', date: '2026-08-17', time: null, venue: null, slides: null
    };
    console.assert(['deck/k1', 'data:text/html,unsafe', 'http://example.com/k1'].every(function (href) {
      return !coffeeValid(Object.assign({}, plantedCoffeeRow, { slides: { href: href } }));
    }) && !coffeeValid(Object.assign({}, plantedCoffeeRow, { slides: 'https://example.com/k1' })),
    'coffeeValid: unsafe and malformed slides rejected');
    console.assert(!coffeeValid(Object.assign({}, plantedCoffeeRow, { time: {} })) &&
      !coffeeValid(Object.assign({}, plantedCoffeeRow, { venue: 7 })) &&
      !coffeeValid(Object.assign({}, plantedCoffeeRow, { slides: { href: 'https://example.com/k1', tag: 7 } })) &&
      !coffeeValid(Object.assign({}, plantedCoffeeRow, { date: '2027-08-01' })),
    'coffeeValid: malformed fields and out-of-season dates rejected');
    console.assert(coffeeValid(Object.assign({}, plantedCoffeeRow, { slides: { href: 'https://example.com/k1', tag: 'PDF' } })),
      'coffeeValid: absolute HTTPS slides with optional string tag');
    console.assert(coffeeValid({ href: 'information-sessions/', cohort: 'K1', date: '2026-08-17' }),
      'coffeeValid: sheet-fed row with time/venue/slides keys OMITTED is valid (live bug 2026-08-05)');
    var plantedCoffeeRows = Object.keys(COFFEE_IDS).map(function (cohort, index) {
      return Object.assign({}, plantedCoffeeRow, { cohort: cohort, date: '2026-08-' + String(17 + index).padStart(2, '0') });
    });
    console.assert(coffeeSetValid(plantedCoffeeRows), 'coffee set: exact cohort set accepted');
    console.assert(!coffeeSetValid(plantedCoffeeRows.concat(Object.assign({}, plantedCoffeeRows[0]))) &&
      !coffeeSetValid(plantedCoffeeRows.map(function (row, index) {
        return index === 5 ? Object.assign({}, row, { cohort: 'K1' }) : row;
      })) && !coffeeSetValid(plantedCoffeeRows.map(function (row, index) {
        return index === 5 ? Object.assign({}, row, { cohort: 'Unknown' }) : row;
      })), 'coffee set: seventh, duplicate and unknown cohorts rejected');
    var plantedCoffeeCard = coffeeCard(plantedCoffeeRow);
    console.assert(plantedCoffeeCard.indexOf('<span class="chip cm-cohort">K1</span>') === plantedCoffeeCard.indexOf('>') + 1,
      'coffeeCard: cohort chip is the first card element');
    // Anchored to bkkToday, not to a typed date (0227): registration renders for
    // upcoming/today only, so a fixed past date made this assert fail every day from
    // 2026-08-18 onward and it was firing in the console as noise.
    var upcomingCoffeeRow = Object.assign({}, plantedCoffeeRow, { date: isoPlusDays(bkkToday, 1) });
    console.assert(coffeeCard(Object.assign({}, upcomingCoffeeRow, { ext: 'https://form.jotform.com/x' })).indexOf('Register for this session') > -1 &&
      coffeeCard(upcomingCoffeeRow).indexOf('Register for this session') === -1 &&
      coffeeCard(Object.assign({}, upcomingCoffeeRow, { ext: 'http://form.jotform.com/x' })).indexOf('Register') === -1,
      'coffeeCard: HTTPS ext renders the registration link; absent or non-HTTPS ext renders none');
    console.assert(coffeeSlides({ cohort: 'K1', date: '2026-08-17', slides: null }, '2026-08-18').indexOf('Expected by 18 Aug 2026') > -1,
      'coffeeSlides: missing past deck keeps its dated expectation through the due date');
    console.assert(coffeeSlides({ cohort: 'K1', date: '2026-08-17', slides: null }, '2026-08-19') === '',
      'coffeeSlides: overdue deck renders nothing at all');
    console.assert(coffeeSlides({ cohort: 'K1', date: '2026-08-20', slides: null }, '2026-08-17').indexOf('within 24 hours') > -1,
      'coffeeSlides: upcoming promise unchanged');
    console.assert(coffeeSlides({ cohort: 'K1', date: '2026-08-17', slides: { href: 'https://example.com/deck', tag: 'PDF' } }, '2026-08-19').indexOf('target="_blank" rel="noopener"') > -1,
      'coffeeSlides: posted deck action unchanged');

    var rows = coffeeRows(P.calendarEvents);
    var contractValid = coffeeSetValid(rows);
    var mounts = {};
    coffeeMount.querySelectorAll('[data-cohort]').forEach(function (el) { mounts[el.dataset.cohort] = el; });
    var handled = {}, validRows = [], malformed = 0;
    rows.forEach(function (row) {
      var mount = mounts[row.cohort];
      if (!coffeeValid(row) || !mount || handled[row.cohort]) {
        malformed += 1;
        if (mount && !handled[row.cohort]) {
          mount.innerHTML = '<p class="cm-failure">This session\'s details could not be loaded.</p>';
          handled[row.cohort] = true;
        }
        return;
      }
      mount.innerHTML = coffeeCard(row);
      handled[row.cohort] = true;
      validRows.push(row);
    });

    var missing = 0;
    Object.keys(mounts).forEach(function (cohort) {
      if (!handled[cohort]) {
        mounts[cohort].innerHTML = '<p class="cm-failure">This session\'s details are unavailable.</p>';
        missing += 1;
      }
    });
    var coffeeErrors = document.getElementById('coffee-errors');
    if (coffeeErrors && !rows.length) {
      var office = P.contacts && P.contacts.office && P.contacts.office.email;
      coffeeErrors.innerHTML = '<p class="cm-failure">Session details are unavailable. Check the <a class="cm-inline-action" href="' + ROOT + 'calendar/">calendar</a>' +
        (office ? ' or <a class="cm-inline-action" href="mailto:' + escAttr(office) + '">email the school office</a>' : '') + '.</p>';
    } else if (coffeeErrors && (!contractValid || malformed || missing)) {
      coffeeErrors.innerHTML = '<p class="cm-failure">One session\'s details could not be loaded. Check the calendar for the latest information.</p>';
    }

    var coffeeTitle = document.getElementById('coffee-title');
    if (coffeeTitle && rows.length === 6 && !malformed && !missing &&
        validRows.every(function (row) { return coffeeState(row.date, bkkToday) === 'past'; })) {
      coffeeTitle.textContent = 'This year\'s sessions';
    }

    var saveGuide = document.getElementById('coffee-save-guide');
    if (saveGuide) {
      var ua = navigator.userAgent || '';
      var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
      saveGuide.textContent = standalone
        ? 'You are viewing this page in the Portal app, so it is already on your home screen.'
        : /Line\//i.test(ua)
          ? 'Open this page in your browser first, then use the browser menu to add it to your home screen.'
          : /iPhone|iPad|iPod/i.test(ua)
            /* Not every iOS browser is Safari, and only Safari has the toolbar Share
               button this line used to name (Adam, 2026-08-06). One neutral sentence is
               true in Safari, Chrome, Firefox and Edge alike; install.js does the real
               per-browser coaching, this is a one-line hint. */
            ? 'Tap Share, or your browser menu, then Add to Home Screen.'
            : 'Bookmark this page, or use your browser menu to add it to your home screen.';
    }
    var coffeeUrl = document.getElementById('coffee-page-url');
    if (coffeeUrl) coffeeUrl.textContent = location.href.split('#')[0];

    if (location.hash) {
      var hashTarget = document.getElementById(location.hash.slice(1));
      if (hashTarget && hashTarget.classList.contains('cm-group')) {
        requestAnimationFrame(function () { hashTarget.scrollIntoView({ block: 'start' }); });
      }
    }
  }

  // 0225: deep-link into the community event cards. A Coming up card links to
  // community/#ev-<date>; arriving on that fragment opens THAT event and closes every
  // other one, so a family lands on the thing they clicked instead of on whichever card
  // the markup ships open. Deliberately NOT folded into the information-sessions hash block
  // above: that one lives inside `if (coffeeMount)` and never runs here.
  // 0236 (Trevor 2026-09-01, explicit yes in the exchange: "when loading .../community/ it
  // should always open the next available date, if not redirected from a card press"). With
  // NO usable hash the page now COMPUTES which card opens instead of trusting the static
  // [open] in the markup. The static one went stale the day its event passed: 7 Sep shipped
  // open and would have sat open through October, and keeping it honest meant a hand edit at
  // every monthly sweep, which is exactly the custody cost 0220 rev 4 accepted and 0225 then
  // half-paid. A hash still wins, so a card press is never overridden.
  var evCards = document.querySelectorAll('details.ev-detail');
  if (evCards.length) {
    // Also on hashchange: a hash-only move is a SAME-DOCUMENT navigation, so the script
    // does not re-run. Without this, browser back/forward between two events leaves the
    // first one open and the URL lying about what is on screen.
    // Returns whether it actually opened something, so the no-hash path can tell a real
    // deep link from a hash that names nothing on this page (a stray #, an anchor from
    // another surface): only a hash that resolves to a card suppresses the date default.
    var openHashEvent = function () {
      if (!location.hash) return false;
      var evTarget = document.getElementById(location.hash.slice(1));
      if (!evTarget || !evTarget.classList.contains('ev-detail')) return false;
      for (var ei = 0; ei < evCards.length; ei++) evCards[ei].open = (evCards[ei] === evTarget);
      requestAnimationFrame(function () { evTarget.scrollIntoView({ block: 'start' }); });
      return true;
    };
    // The date comes from the card's OWN id (ev-YYYY-MM-DD), the same string the deep link
    // already uses, so a new card needs nothing typed beyond the id it needs anyway and a
    // malformed id is skipped rather than guessed at. "Next available" = the earliest card
    // still >= today (a card is live all of its own day, matching every other surface's
    // >= bkkToday test). When every card has passed, the LAST one by date stays open so the
    // page is never all-collapsed with no explanation; the sweep that removes passed cards
    // is what actually keeps that case from being reached.
    var EV_ID = /^ev-(\d{4}-\d{2}-\d{2})$/;
    var openNextEvent = function () {
      var best = null, last = null;
      for (var ni = 0; ni < evCards.length; ni++) {
        var m = EV_ID.exec(evCards[ni].id || '');
        if (!m) continue;
        var nd = m[1];
        if (!last || nd > last.d) last = { d: nd, el: evCards[ni] };
        if (nd >= bkkToday && (!best || nd < best.d)) best = { d: nd, el: evCards[ni] };
      }
      var pick = best || last;
      if (!pick) return;
      for (var nj = 0; nj < evCards.length; nj++) evCards[nj].open = (evCards[nj] === pick.el);
    };
    if (!openHashEvent()) openNextEvent();
    window.addEventListener('hashchange', openHashEvent);
  }

  /* Save-this-event control ON the event page (issue 0263, Trevor 2026-09-16: "can every
     event page also carry over the subscribe buttons from /calendar so that families can
     save events even once they are in the event... this should be the default for all event
     pages"). A family arrives here FROM a calendar row that carried the control, and until
     now the page they landed on did not have it.

     DATA-DRIVEN ON PURPOSE. The alternative was hand-written markup per page, the community/
     pattern from 0220 rev 4. That hardcodes the date into page HTML while data.js is
     regenerated from the SSOT sheet on every PULL=1, so a date that moves in the sheet moves
     on /calendar and stays wrong in the button, silently, with no gate covering it (0235 was
     exactly that failure, live). Reading the same rows the calendar reads means one date,
     two surfaces, and connections.md has one less repeated claim to police.

     MATCHED BY URL, NOT BY SLUG. The page claims a row when the row's resolved href IS this
     page, so a nested destination ('events/sports-day/') and a portal-test subpath both work
     without a second grammar to keep in step with HREF_RE.

     DEFAULT-ON AND SELF-GATING. Any page a calendar row points at gets the control, so a new
     event page needs no markup at all. A page no row points at renders nothing, so arrival/,
     lunch/ and transport/ need no opt-out list. Two explicit outs: data-cal-save="off" on the
     main, and any page already carrying an .ics-btn, which is what keeps community/ (whose
     cards carry their own static buttons) from doubling up.

     ALL CAMPUS DATES, EACH LABELLED (Trevor's call, 2026-09-16). loy-krathong/ is hrefed by
     three rows: City 24 Nov, Samakee 24 Nov, Thong Lor 25 Nov. The page is campus-neutral by
     design, so a family has to be able to see which date is theirs. This does NOT reopen
     0255: that rule governs the CALENDAR surfaces, where a campus page must never leak a
     sibling campus's row. An event page is the event, not a campus. The campus line renders
     only when the matched set actually spans more than one, so a City-only page stays quiet
     and no row gains a label that tells a family nothing. */
  var PE_CAMPUS = { thonglor: 'The Purple Elephants (55, 39, 49)', samakee: 'The Purple Elephant (Samakee)' };
  // 0245: these are the campus names, and "Thong Lor PEs" is never one of them.
  function campusLabel(e) { return e && e.pe ? (PE_CAMPUS[e.pe] || '') : 'The City School'; }
  function spansCampuses(rows) {
    var seen = {};
    (rows || []).forEach(function (e) { seen[campusLabel(e)] = 1; });
    return Object.keys(seen).length > 1;
  }
  // A directory URL and its index.html are the same page; absHref only ever yields the first.
  function normPageUrl(u) { return String(u || '').replace(/index\.html$/, ''); }
  // An event is still savable through its last day: a multi-day row (`until` inclusive, the
  // contract toICS reads) stays until it ends, never only through its first morning.
  function isUpcoming(e, todayISO) {
    return ((e.until && e.until >= e.date) ? e.until : e.date) >= todayISO;
  }
  /* Pure, so the asserts below can drive it: `resolve` is absHref in the live call and a stub
     in the self-check. Dedupe keeps campus in the key, so two campuses sharing a date stay two
     rows (both real, both savable) while a row listed twice collapses.

     ALL DATES, PAST INCLUDED, BY OPT-IN (Trevor 2026-12-01, issues 0289 and 0290). data-cal-save="all" on the main keeps rows whose day has passed, so a page that is the year's record of an event (parent-teacher-conference/, holiday-pageants/) lists every date with its buttons and rebuilds itself from next year's calendar rows. data-cal-save-title="..." replaces the heading on such a page. Neither attribute changes any page that does not set it. */
  function savePageRows(rows, resolve, pageUrl, todayISO, all) {
    var here = normPageUrl(pageUrl), seen = {}, out = [];
    (rows || []).forEach(function (e) {
      if (!e || !e.href || !e.date) return;
      var abs = resolve(e.href);
      if (!abs || normPageUrl(abs) !== here) return;
      if (!all && !isUpcoming(e, todayISO)) return;
      var k = e.date + '|' + e.title + '|' + (e.pe || '');
      if (seen[k]) return;
      seen[k] = 1;
      out.push(e);
    });
    return out.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
  }
  console.assert(campusLabel({ pe: 'thonglor' }) === 'The Purple Elephants (55, 39, 49)' && campusLabel({ pe: 'samakee' }) === 'The Purple Elephant (Samakee)' && campusLabel({}) === 'The City School', 'campusLabel: the 0245 names, City for a row with no pe');
  console.assert(!spansCampuses([{}, {}]) && spansCampuses([{}, { pe: 'samakee' }]), 'spansCampuses: only a genuinely mixed set is labelled');
  console.assert(isUpcoming({ date: '2026-11-24' }, '2026-11-24') && !isUpcoming({ date: '2026-11-24' }, '2026-11-25'), 'isUpcoming: an event is savable on its own day, gone the next');
  console.assert(isUpcoming({ date: '2026-10-12', until: '2026-10-16' }, '2026-10-15'), 'isUpcoming: a multi-day row survives to its last day');
  console.assert(normPageUrl('https://x.test/loy-krathong/index.html') === 'https://x.test/loy-krathong/', 'normPageUrl: index.html is the directory');
  // The real Loy Krathong shape, the reason Trevor asked for all three: two campuses on one
  // date and a third on the next, and every one of them has to reach the page.
  var LK_FIX = [
    { date: '2026-11-24', href: 'loy-krathong/', title: 'ELC celebrates Loy Krathong', sub: '' },
    { date: '2026-11-24', href: 'loy-krathong/', pe: 'samakee', title: 'Loy Krathong Celebrations', sub: '' },
    { date: '2026-11-25', href: 'loy-krathong/', pe: 'thonglor', title: 'Loy Krathong Celebrations', sub: '' },
    { date: '2026-11-24', href: 'loy-krathong/', pe: 'samakee', title: 'Loy Krathong Celebrations', sub: '' },
    { date: '2026-09-01', href: 'loy-krathong/', title: 'Last year', sub: '' },
    { date: '2026-11-24', href: 'open-house/', title: 'Another page', sub: '' }
  ];
  var LK_RESOLVE = function (h) { return 'https://x.test/' + h; };
  console.assert(savePageRows(LK_FIX, LK_RESOLVE, 'https://x.test/loy-krathong/', '2026-09-16').length === 3, 'savePageRows: three campus rows, the duplicate collapsed, the past row and the other page dropped');
  console.assert(savePageRows(LK_FIX, LK_RESOLVE, 'https://x.test/loy-krathong/', '2026-09-16')[2].pe === 'thonglor', 'savePageRows: sorted by date, Thong Lor last');
  console.assert(spansCampuses(savePageRows(LK_FIX, LK_RESOLVE, 'https://x.test/loy-krathong/', '2026-09-16')), 'savePageRows: the Loy Krathong set spans campuses, so every row gets its campus');
  console.assert(savePageRows(LK_FIX, LK_RESOLVE, 'https://x.test/loy-krathong/', '2026-09-16', true).length === 4, 'savePageRows: all=true keeps the past row, the duplicate still collapses');
  console.assert(savePageRows(LK_FIX, LK_RESOLVE, 'https://x.test/loy-krathong/', '2026-09-16', true)[0].title === 'Last year', 'savePageRows: all=true is still sorted by date');
  console.assert(savePageRows(LK_FIX, LK_RESOLVE, 'https://x.test/lunch/', '2026-09-16').length === 0, 'savePageRows: a page no row points at renders nothing, so no opt-out list is needed');
  console.assert(savePageRows([{ date: '2026-11-24', href: '../up/', title: 'x' }], function () { return null; }, 'https://x.test/loy-krathong/', '2026-09-16').length === 0, 'savePageRows: an href the grammar rejects never matches a page');

  var saveMain = document.querySelector('main');
  var saveHead = saveMain && saveMain.querySelector('.page-head');
  if (saveMain && saveHead && saveMain.getAttribute('data-cal-save') !== 'off' && !saveMain.querySelector('.ics-btn')) {
    var saveMode = saveMain.getAttribute('data-cal-save');
    var saveTitle = saveMain.getAttribute('data-cal-save-title');
    var saveHere = normPageUrl(location.origin + location.pathname);
    var saveRows = savePageRows((P.calendarEvents || []).concat(P.peEvents || []), absHref, saveHere, bkkToday, saveMode === 'all');
    if (saveRows.length) {
      var saveSpans = spansCampuses(saveRows);
      var saveWrap = document.createElement('div');
      saveWrap.className = 'section';
      saveWrap.innerHTML =
        '<div class="sec-eyebrow"><span class="eyebrow">' +
        (saveRows.length > 1 ? 'Save these dates to your calendar' : 'Save this to your calendar') +
        '</span><span class="ln"></span></div>' +
        saveRows.map(function (e) {
          var d = new Date(e.date + 'T00:00:00Z');
          // The campus is the line a family needs on a shared page; its own sub is what it
          // needs everywhere else. Never both: .es is uppercase mono and two stacked lines
          // of it turn a save control into a paragraph.
          var line = saveSpans ? campusLabel(e) : (e.sub || '');
          return '<div class="ev-row"><span class="dte' + (e.date === bkkToday ? ' today' : '') + '">' +
            DOW[d.getUTCDay()] + ' ' + pad(d.getUTCDate()) + ' ' + FN_MONS[d.getUTCMonth()] + '</span>' +
            '<div class="ev-main"><div class="et">' + e.title + '</div>' +
            (line ? '<div class="es">' + line + '</div>' : '') + '</div>' +
            // No linked title: the family is already on the page the link would go to. The
            // share target is this page for the same reason.
            calActions(e.date, e.title, e.sub, e.href, e.until, saveHere, e.time, e.venue) +
            '</div>';
        }).join('');
      if (saveTitle) saveWrap.querySelector('.eyebrow').textContent = saveTitle;
      saveHead.parentNode.insertBefore(saveWrap, saveHead.nextSibling);
    }
  }

  // Version stamp (0061): rewrite the footer fine print from PORTAL.version + build.
  // data.js is network-first, so a new deploy restamps every page the moment fresh
  // data lands, the visible signal that the update propagated. Static HTML keeps a
  // hardcoded version string as the no-JS fallback.
  // 0097: the version number and the review-window disclaimer are two separate decisions, and
  // they came apart at v1.0. The number is still 0.9x because Trevor's edit waves have not
  // stopped and the 1.0 flip is his call out loud; the disclaimer went because families arrive
  // the next morning and it had stopped being true. Wording and reasoning both live in 0097.
  var fineStamp = document.querySelector('.fine');
  if (fineStamp && P.version) {
    /* The review-window disclaimer clause came off here at v1.0 (issue 0097). The version
       number stays: the edit waves have not stopped, and the 1.0 flip is a call Trevor makes
       out loud. Both carriers must agree, this one and the static HTML footer, and THIS is
       the one that actually paints the footer: changing only the HTML looks fixed and is not.
       The clause itself is quoted in 0097, not here, because this file publishes. */
    fineStamp.textContent = P.version + (P.build ? ' · ' + P.build : '');
  }

  // Page-open beacon (issue 0028 / W1): one anonymous datapoint per view, to the
  // ops worker. DNT '1' opts out. Fire-and-forget: no cookies, no IP/UA stored, and
  // it never blocks or errors the page (wrapped, sendBeacon returns immediately).
  // 0054: a ?ref= campaign tag (naming a send we mailed, never a person) rides along;
  // the fixed vocabulary is enforced at the worker's store boundary, so an off-list
  // tag is dropped there and the readout never sprawls.
  try {
    if (!navigator.doNotTrack || navigator.doNotTrack !== '1') {
      var beacon = { path: location.pathname.replace(/^.*portal-test/, '') || location.pathname };
      var beaconRef = new URLSearchParams(location.search).get('ref');
      if (beaconRef) beacon.ref = beaconRef;
      navigator.sendBeacon && navigator.sendBeacon(
        'https://elc-ops.elcportal.workers.dev/hit',
        JSON.stringify(beacon)
      );
    }
  } catch (e) {}
})();

/* Portal-wide search (sprint 3 F1). Self-contained, appended after the main
   render IIFE (lane A owns that one). The index (assets/search-index.json) is
   built at deploy by tools/build-search.py; if it is absent the fetch fails and
   search silently stays inert (no console error). Every page's search input
   carries data-root = its rel prefix, so result links resolve from any depth. */
(function () {
  var input = document.getElementById('q');
  var box = document.getElementById('q-results');
  if (!input || !box) return;
  var root = input.getAttribute('data-root') || '';
  var index = null, loading = false;

  // A field may be a string or (defensively) an array; fold to one lowercased string.
  function field(v) { return (Array.isArray(v) ? v.join(' ') : (v == null ? '' : v)).toLowerCase(); }
  // Rank: a title hit (3) beats a heading hit (2) beats a body hit (1); 0 = no hit.
  function score(e, q) {
    if (field(e.t).indexOf(q) > -1) return 3;
    if (field(e.h).indexOf(q) > -1) return 2;
    if (field(e.b).indexOf(q) > -1) return 1;
    return 0;
  }
  console.assert(
    score({ t: 'Swimming', h: '', b: 'pool' }, 'swim') > score({ t: '', h: '', b: 'swimming club' }, 'swim'),
    'search: a title hit outranks a body hit');

  function hide() { box.hidden = true; box.textContent = ''; }

  function run() {
    var q = input.value.trim().toLowerCase();
    if (q.length < 2) { hide(); return; }
    if (!index) return;                       // not loaded yet; focus handler will re-run
    var hits = index.map(function (e) { return { e: e, s: score(e, q) }; })
                    .filter(function (r) { return r.s > 0; })
                    .sort(function (a, b) { return b.s - a.s; })
                    .slice(0, 6);
    box.textContent = '';
    if (!hits.length) {
      var none = document.createElement('div');
      none.className = 'q-none';
      none.textContent = 'No pages match';
      box.appendChild(none);
    } else {
      hits.forEach(function (r) {
        var a = document.createElement('a');
        // u is site-root-relative (home is "/"); data-root is the prefix back to
        // root, so strip u's leading slash before joining. Empty (home from home)
        // falls back to "./".
        a.href = (root + String(r.e.u).replace(/^\//, '')) || './';
        a.textContent = r.e.t;
        box.appendChild(a);
      });
    }
    box.hidden = false;
  }

  function load() {
    if (index) { run(); return; }
    if (loading) return;
    loading = true;
    fetch(root + 'assets/search-index.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw 0; return r.json(); })
      .then(function (j) { index = Array.isArray(j) ? j : (j && j.pages) || []; run(); })
      .catch(function () { loading = false; });   // silent: leave search inert
  }

  input.addEventListener('focus', load);
  input.addEventListener('input', run);
  input.addEventListener('blur', function () { setTimeout(hide, 150); });  // let a result click land first
  input.addEventListener('keydown', function (e) { if (e.key === 'Escape') { hide(); input.blur(); } });
})();

/* PWA update flow (0061). A new service worker taking control means a fresh build
   shipped (sw.js skipWaiting + clients.claim make that immediate). Reload ONCE to
   adopt it, but never yank a reader mid-page: if the tab is backgrounded, reload
   now; if it is in the foreground, hold until the reader leaves and returns. Skip
   the very first controller acquisition: a first-ever visit installs the SW with
   no prior version to replace, so that controllerchange must not reload. Guarded by
   a one-shot flag so it can never loop. Self-contained IIFE, no PORTAL dependency. */
(function () {
  if (!('serviceWorker' in navigator)) return;
  var hadController = !!navigator.serviceWorker.controller;  // captured before any update
  var reloaded = false;
  function go() {
    if (reloaded) return;
    reloaded = true;
    location.reload();
  }

  /* ASK for an update, don't only react to one (Trevor, 2026-08-08, on his phone: the
     settings cog was missing until he pulled to refresh). The handler below was
     complete for what it did, but nothing ever triggered it in the installed app: a
     browser only re-fetches sw.js on a NAVIGATION, and a PWA resumed from the app
     switcher does not navigate. So a family could sit on a build for days, and
     pull-to-refresh was the only cure: the update path existed but had no doorbell.

     reg.update() is that doorbell, rung when the app is put away and again when it is
     picked up. Putting it away is the valuable half: the new worker installs while
     nobody is looking, controllerchange fires against a hidden page, the branch below
     reloads immediately, and the family returns to a fresh app having seen nothing.
     Throttled because visibilitychange also fires on every app-switcher glance. */
  var resumedAt = 0;
  var lastCheck = 0;
  navigator.serviceWorker.ready.then(function (reg) {
    function ask() {
      var now = Date.now();
      if (now - lastCheck < 60000) return;   // one check a minute is plenty
      lastCheck = now;
      try { reg.update(); } catch (e) {}     // offline / throttled by the UA: nothing to do
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') resumedAt = Date.now();
      ask();
    });
    ask();
  });

  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!hadController) return;              // first SW claim on a fresh visit: nothing to refresh
    /* Just resumed: the family has arrived but has not started reading, so the reload
       reads as the app opening rather than as the page yanked out from under them.
       This is the case Trevor hit, and deferring here is what left him refreshing by
       hand. Outside that window the original guard stands: never interrupt a reader. */
    if (document.visibilityState === 'visible' && Date.now() - resumedAt > 5000) {
      // reader is looking: wait until the tab is hidden then shown again, so the
      // refresh lands on their return, not mid-sentence.
      document.addEventListener('visibilitychange', function onVis() {
        if (document.visibilityState === 'visible') {
          document.removeEventListener('visibilitychange', onVis);
          go();
        }
      });
    } else {
      go();          // backgrounded, or just picked up: reload now, nobody is mid-sentence
    }
  });
})();
