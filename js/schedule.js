// Classroom Widget — timetable engine
// Zero-hour exam subjects: Mon 7 Dec = Math A, Tue 8 = Math B, Wed 9 = Physics, Thu 10 = Chemistry.
// From Friday 11 Dec onward: classes 9:10 am - 5:00 pm, juice 10:40-10:50,
// lunch 1:25-2:00 pm, short break 3:00-3:10 pm. Study hours unchanged.
(function () {
  "use strict";

  var ZERO_HOUR = {
    "2026-12-07": "Math A Exam",
    "2026-12-08": "Math B Exam",
    "2026-12-09": "Physics Exam",
    "2026-12-10": "Chemistry Exam"
  };

  var TIMETABLES = {
    // In effect up to and including Thursday 10 December 2026
    examWeek: [
      { s: "07:30", e: "08:40", n: "Morning Study",  t: "study" },
      { s: "09:10", e: "10:00", n: "Math A",         t: "class" },
      { s: "10:00", e: "10:40", n: "English",        t: "class" },
      { s: "10:40", e: "11:00", n: "Juice Break",    t: "break" },
      { s: "11:00", e: "11:40", n: "Math B",         t: "class" },
      { s: "11:40", e: "12:20", n: "Verbal / Quant", t: "class" },
      { s: "12:20", e: "13:00", n: "Chemistry",      t: "class" },
      { s: "13:00", e: "13:45", n: "Lunch Break",    t: "lunch" },
      { s: "13:45", e: "14:20", n: "__LANG_SLOT__",  t: "class" },
      { s: "14:20", e: "15:00", n: "Verbal / Quant", t: "class" },
      { s: "15:00", e: "15:50", n: "Physics",        t: "class" },
      { s: "15:50", e: "16:05", n: "Settling In",    t: "transition" },
      { s: "16:05", e: "17:00", n: "__ZERO_HOUR__",  t: "exam" },
      { s: "17:00", e: "18:00", n: "Snack Break",    t: "break" },
      { s: "18:00", e: "20:00", n: "Evening Study",  t: "study" },
      { s: "20:00", e: "20:30", n: "Dinner",         t: "meal" },
      { s: "20:30", e: "21:30", n: "Night Study",    t: "study" }
    ],
    // From Friday 11 December 2026 onward
    // Anchors: start 9:10, juice 10:40-10:50, lunch 13:25-14:00,
    // short break 15:00-15:10, day ends 17:00. Study hours unchanged.
    regular: [
      { s: "07:30", e: "08:40", n: "Morning Study",  t: "study" },
      { s: "09:10", e: "10:00", n: "Math A",         t: "class" },
      { s: "10:00", e: "10:40", n: "English",        t: "class" },
      { s: "10:40", e: "10:50", n: "Juice Break",    t: "break" },
      { s: "10:50", e: "11:40", n: "Math B",         t: "class" },
      { s: "11:40", e: "12:30", n: "Verbal / Quant", t: "class" },
      { s: "12:30", e: "13:25", n: "Chemistry",      t: "class" },
      { s: "13:25", e: "14:00", n: "Lunch Break",    t: "lunch" },
      { s: "14:00", e: "15:00", n: "__LANG_SLOT__",  t: "class" },
      { s: "15:00", e: "15:10", n: "Short Break",    t: "break" },
      { s: "15:10", e: "16:00", n: "Verbal / Quant", t: "class" },
      { s: "16:00", e: "17:00", n: "Physics",        t: "class" },
      { s: "17:00", e: "18:00", n: "Snack Break",    t: "break" },
      { s: "18:00", e: "20:00", n: "Evening Study",  t: "study" },
      { s: "20:00", e: "20:30", n: "Dinner",         t: "meal" },
      { s: "20:30", e: "21:30", n: "Night Study",    t: "study" }
    ]
  };

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function toMin(hhmm) {
    var p = hhmm.split(":");
    return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
  }

  function dateKey(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  // Mon-Wed -> French, Thu-Sat -> Math A
  function langSlotName(dow) {
    return (dow >= 1 && dow <= 3) ? "French" : "Math A";
  }

  // Returns array of {startMin, endMin, name, type} or null on Sunday
  function getDayPeriods(date) {
    var dow = date.getDay();
    if (dow === 0) return null; // Sunday holiday

    var key = dateKey(date);
    var base = (key <= "2026-12-10") ? TIMETABLES.examWeek : TIMETABLES.regular;

    return base.map(function (p) {
      var name = p.n;
      if (name === "__LANG_SLOT__") name = langSlotName(dow);
      if (name === "__ZERO_HOUR__") name = ZERO_HOUR[key] || "Zero Hour";
      return {
        startMin: toMin(p.s),
        endMin: toMin(p.e),
        name: name,
        type: p.t
      };
    });
  }

  function fmtClock(min) {
    var h = Math.floor(min / 60), m = min % 60;
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    var ap = h < 12 ? "AM" : "PM";
    return h12 + ":" + pad(m) + " " + ap;
  }

  function fmtDur(ms) {
    var total = Math.max(0, Math.round(ms / 1000));
    var h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    if (h > 0) return h + ":" + pad(m) + ":" + pad(s);
    return m + ":" + pad(s);
  }

  function fmtHuman(ms) {
    var total = Math.max(0, Math.round(ms / 60000));
    if (total < 1) return "less than a minute";
    var h = Math.floor(total / 60), m = total % 60;
    if (h > 0) return h + "h " + (m > 0 ? m + "m" : "").trim();
    return m + " min";
  }

  window.CW_SCHEDULE = {
    getDayPeriods: getDayPeriods,
    dateKey: dateKey,
    fmtClock: fmtClock,
    fmtDur: fmtDur,
    fmtHuman: fmtHuman,
    ZERO_HOUR: ZERO_HOUR
  };
})();
