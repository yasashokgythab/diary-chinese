/* =========================================================
   Бамбук · Журнал посещаемости — логика
   16 занятий (02.11 — 09.12.2026, Пн / Ср / Сб)
   ========================================================= */

(function () {
  "use strict";

  var $ = ZHUI.$;
  var store = ZHUI.store;
  var toast = ZHUI.toast;
  var esc = ZHUI.escapeHtml;

  /* ---------- даты ---------- */

  var DATES = [
    { iso: "2026-11-02", day: "Пн", label: "02", month: 11 },
    { iso: "2026-11-07", day: "Сб", label: "07", month: 11, weekend: true },
    { iso: "2026-11-09", day: "Пн", label: "09", month: 11 },
    { iso: "2026-11-11", day: "Ср", label: "11", month: 11 },
    { iso: "2026-11-14", day: "Сб", label: "14", month: 11, weekend: true },
    { iso: "2026-11-16", day: "Пн", label: "16", month: 11 },
    { iso: "2026-11-18", day: "Ср", label: "18", month: 11 },
    { iso: "2026-11-21", day: "Сб", label: "21", month: 11, weekend: true },
    { iso: "2026-11-23", day: "Пн", label: "23", month: 11 },
    { iso: "2026-11-25", day: "Ср", label: "25", month: 11 },
    { iso: "2026-11-28", day: "Сб", label: "28", month: 11, weekend: true },
    { iso: "2026-11-30", day: "Пн", label: "30", month: 11 },
    { iso: "2026-12-02", day: "Ср", label: "02", month: 12 },
    { iso: "2026-12-05", day: "Сб", label: "05", month: 12, weekend: true },
    { iso: "2026-12-07", day: "Пн", label: "07", month: 12 },
    { iso: "2026-12-09", day: "Ср", label: "09", month: 12 },
  ];

  var TOTAL = DATES.length;
  var CURRENT_INDEX = DATES.findIndex(function (d) {
    return d.iso === "2026-12-02";
  });

  /* Четыре даты, которые уже есть в кабинете учителя (bamboo:attendance). */
  var COMMON_DATES = ["2026-11-25", "2026-11-28", "2026-11-30", "2026-12-02"];
  var COMMON_INDEX = COMMON_DATES.map(function (iso) {
    return DATES.findIndex(function (d) {
      return d.iso === iso;
    });
  });

  var MONTHS = (function () {
    var result = [];
    DATES.forEach(function (d, i) {
      var last = result[result.length - 1];
      if (!last || last.month !== d.month) {
        result.push({ month: d.month, name: d.month === 11 ? "Ноябрь" : "Декабрь", from: i, count: 0 });
      }
      result[result.length - 1].count += 1;
    });
    return result;
  })();

  /* ---------- отметки ---------- */

  var ATT_ORDER = ["p", "l", "a"];
  var ATT_LETTER = { p: "П", l: "О", a: "Н" };
  var ATT_LABEL = { p: "Присутствовал", l: "Опоздал", a: "Пропустил" };
  var GRADE_LABEL = { 5: "Отлично", 4: "Хорошо", 3: "Надо поработать", 2: "Тревога" };

  var attendanceOverrides = readOverrides("journalAttendance");
  var gradeOverrides = readOverrides("journalGrades");

  function readOverrides(key) {
    var value = store.get(key, {});
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }

  function baseStudent(id) {
    var students = (window.ZH && window.ZH.students) || [];
    for (var i = 0; i < students.length; i += 1) {
      if (students[i].id === id) return students[i];
    }
    return null;
  }

  function teacherMarks(student) {
    var map = store.get("attendance", {});
    if (map && typeof map === "object" && !Array.isArray(map)) {
      var raw = map[student && student.id];
      if (Array.isArray(raw)) return raw;
    }
    return student && Array.isArray(student.attendance) ? student.attendance : [];
  }

  function seedMarks(student) {
    var source = teacherMarks(student);
    return DATES.map(function (_, index) {
      var common = COMMON_INDEX.indexOf(index);
      if (common !== -1) {
        var mark = source[common];
        return ATT_ORDER.indexOf(mark) !== -1 ? mark : "p";
      }
      /* Прошедшие занятия по умолчанию отмечены, будущие — пустые. */
      return index <= CURRENT_INDEX ? "p" : "";
    });
  }

  function seedGrades(student) {
    var source = student && Array.isArray(student.grades) ? student.grades : [];
    return DATES.map(function (_, index) {
      var common = COMMON_INDEX.indexOf(index);
      if (common === -1) return null;
      var value = source[common];
      return value == null || value === "" ? null : Number(value);
    });
  }

  function rawArray(overrides, id) {
    var raw = overrides[id];
    return Array.isArray(raw) && raw.length === TOTAL ? raw : null;
  }

  function marksFor(id) {
    var student = baseStudent(id);
    var raw = rawArray(attendanceOverrides, id) || seedMarks(student);
    return DATES.map(function (_, index) {
      var mark = raw[index];
      return ATT_ORDER.indexOf(mark) !== -1 ? mark : "";
    });
  }

  function gradesFor(id) {
    var student = baseStudent(id);
    var raw = rawArray(gradeOverrides, id) || seedGrades(student);
    return DATES.map(function (_, index) {
      var value = raw[index];
      return value == null || value === "" ? null : Number(value);
    });
  }

  function attendanceRate(marks) {
    var total = 0;
    var sum = 0;
    marks.forEach(function (mark) {
      if (mark === "p") {
        total += 1;
        sum += 1;
      } else if (mark === "l") {
        total += 1;
        sum += 0.5;
      } else if (mark === "a") {
        total += 1;
      }
    });
    return total ? Math.round((sum / total) * 100) : 0;
  }

  function averageGrade(grades) {
    var values = grades.filter(function (g) {
      return g != null;
    });
    if (!values.length) return 0;
    var sum = values.reduce(function (acc, value) {
      return acc + value;
    }, 0);
    return Math.round((sum / values.length) * 10) / 10;
  }

  function missedCount(marks) {
    return marks.filter(function (mark) {
      return mark === "a";
    }).length;
  }

  function decimals(value) {
    return value ? value.toFixed(1).replace(".", ",") : "—";
  }

  /* ---------- рендер ---------- */

  function renderHead() {
    var head = $("#journalHead");
    if (!head) return;

    var html = '<tr class="jthead-month">';
    html +=
      '<th class="jth-name" rowspan="2" scope="col">' +
      '<span class="jth-name__hz">学生</span>' +
      '<span class="jth-name__ru">Ученик</span>' +
      "</th>";

    MONTHS.forEach(function (month) {
      html +=
        '<th class="jth-month" colspan="' + month.count + '" scope="colgroup">' +
        esc(month.name) +
        '<span class="jth-month__count">' + month.count + " зан.</span>" +
        "</th>";
    });

    html += '<th class="jth-summary jth-avg" rowspan="2" scope="col">Средний<br>балл</th>';
    html += '<th class="jth-summary jth-miss" rowspan="2" scope="col">Пропуски</th>';
    html += "</tr>";

    html += '<tr class="jthead-dates">';
    DATES.forEach(function (date, index) {
      var classes = ["jth-date"];
      if (date.weekend) classes.push("is-weekend");
      if (index === CURRENT_INDEX) classes.push("is-current");
      html +=
        '<th class="' + classes.join(" ") + '" scope="col" data-col="' + index + '">' +
        '<span class="jth-date__day">' + esc(date.day) + "</span>" +
        '<span class="jth-date__num">' + esc(date.label) + "</span>" +
        (index === CURRENT_INDEX ? '<span class="jth-date__dot" aria-hidden="true"></span>' : "") +
        "</th>";
    });
    html += "</tr>";

    head.innerHTML = html;
  }

  function cellHtml(student, index, marks, grades) {
    var mark = marks[index] || "";
    var grade = grades[index];

    var attClasses = ["jcell__att", mark ? "jatt--" + mark : "jatt--none"];
    var gradeClasses = ["jcell__grade", grade ? "jgrade--" + grade : "jgrade--empty"];

    var tdClasses = ["jtd-date"];
    if (DATES[index].weekend) tdClasses.push("is-weekend");
    if (index === CURRENT_INDEX) tdClasses.push("is-current");

    return (
      '<td class="' + tdClasses.join(" ") + '" data-student="' + esc(student.id) + '" data-col="' + index + '">' +
      '<div class="jcell">' +
      '<button type="button" class="' + gradeClasses.join(" ") + '" data-action="grade" ' +
      'data-student="' + esc(student.id) + '" data-col="' + index + '" ' +
      'aria-label="Оценка за ' + esc(DATES[index].label) + ' — ' + esc(student.name) + '">' +
      (grade ? esc(grade) : "·") +
      "</button>" +
      '<button type="button" class="' + attClasses.join(" ") + '" data-action="attend" ' +
      'data-student="' + esc(student.id) + '" data-col="' + index + '" data-mark="' + esc(mark) + '" ' +
      'title="' + (mark ? esc(ATT_LABEL[mark]) : "Отметить посещаемость") + '" ' +
      'aria-label="' + (mark ? esc(ATT_LABEL[mark]) : "Нет отметки") + ' — ' + esc(student.name) + '">' +
      (mark ? esc(ATT_LETTER[mark]) : "·") +
      "</button>" +
      "</div>" +
      "</td>"
    );
  }

  function rowHtml(student, number) {
    var marks = marksFor(student.id);
    var grades = gradesFor(student.id);

    var cells = DATES.map(function (_, index) {
      return cellHtml(student, index, marks, grades);
    }).join("");

    var average = averageGrade(grades);
    var missed = missedCount(marks);

    return (
      '<tr data-student="' + esc(student.id) + '">' +
      '<th class="jtd-name" scope="row">' +
      '<span class="jrow__num">' + (number < 10 ? "0" + number : number) + "</span>" +
      '<span class="avatar avatar--sm">' + esc(student.hanzi || "学") + "</span>" +
      '<span class="jrow__who">' +
      "<strong>" + esc(student.name) + "</strong>" +
      "<span>" + esc(student.pinyin || student.hanzi || "") + "</span>" +
      "</span>" +
      "</th>" +
      cells +
      '<td class="jtd-summary jtd-avg">' +
      "<strong" + (average && average < 3.5 ? ' class="is-low"' : "") + ">" +
      esc(decimals(average)) +
      "</strong>" +
      "<span>из 5</span>" +
      "</td>" +
      '<td class="jtd-summary jtd-miss">' +
      "<strong" + (missed > 2 ? ' class="is-alert"' : "") + ">" +
      (missed > 0 ? missed : "—") +
      "</strong>" +
      "<span>занятий</span>" +
      "</td>" +
      "</tr>"
    );
  }

  function render() {
    var body = $("#journalBody");
    if (!body) return;

    var students = (window.ZH && window.ZH.students) || [];
    var search = $("#journalSearch");
    var query = search ? search.value.trim().toLowerCase() : "";

    var filtered = students.filter(function (student) {
      if (!query) return true;
      return [student.name, student.hanzi, student.pinyin]
        .join(" ")
        .toLowerCase()
        .indexOf(query) !== -1;
    });

    if (!filtered.length) {
      body.innerHTML =
        '<tr><td class="journal-empty" colspan="' + (TOTAL + 3) + '">' +
        '<span class="journal-empty__hz">空</span>' +
        "<strong>Ученик не найден</strong>" +
        "<span>Попробуйте другое имя или иероглиф</span>" +
        "</td></tr>";
    } else {
      body.innerHTML = filtered
        .map(function (student) {
          return rowHtml(student, students.indexOf(student) + 1);
        })
        .join("");
    }

    var count = $("#journalCount");
    if (count) {
      count.textContent = query
        ? "Найдено: " + filtered.length + " из " + students.length
        : students.length + " учеников";
    }

    renderStats(students);
  }

  function renderStats(students) {
    var totalMarks = 0;
    var totalWeight = 0;
    var gradeSum = 0;
    var gradeCount = 0;
    var missed = 0;

    students.forEach(function (student) {
      var marks = marksFor(student.id);
      var grades = gradesFor(student.id);

      marks.forEach(function (mark) {
        if (!mark) return;
        totalMarks += 1;
        if (mark === "p") totalWeight += 1;
        if (mark === "l") totalWeight += 0.5;
        if (mark === "a") missed += 1;
      });

      grades.forEach(function (grade) {
        if (grade == null) return;
        gradeSum += grade;
        gradeCount += 1;
      });
    });

    setText("statStudents", students.length);
    setText("statAttendance", totalMarks ? Math.round((totalWeight / totalMarks) * 100) + "%" : "—");
    setText("statAverage", gradeCount ? decimals(Math.round((gradeSum / gradeCount) * 10) / 10) : "—");
    setText("statMissed", missed);
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  /* ---------- изменение данных ---------- */

  function syncTeacherAttendance(studentId, journalIndex, mark) {
    var position = COMMON_INDEX.indexOf(journalIndex);
    if (position === -1) return;

    var map = store.get("attendance", {});
    if (!map || typeof map !== "object" || Array.isArray(map)) map = {};

    var student = baseStudent(studentId);
    var raw = map[studentId];
    if (!Array.isArray(raw)) {
      raw = student && Array.isArray(student.attendance) ? student.attendance.slice() : [];
    }
    while (raw.length < COMMON_DATES.length) raw.push("p");

    raw[position] = mark;
    map[studentId] = raw;
    store.set("attendance", map);
  }

  function setMark(studentId, index, mark) {
    var marks = marksFor(studentId);
    marks[index] = mark;
    attendanceOverrides[studentId] = marks;
    store.set("journalAttendance", attendanceOverrides);
    syncTeacherAttendance(studentId, index, mark);
    render();
    return mark;
  }

  /* Изменения посещаемости из кабинета учителя подтягиваем в общие даты. */
  function mergeTeacherAttendance() {
    var map = store.get("attendance", {});
    if (!map || typeof map !== "object" || Array.isArray(map)) return;

    var changed = false;

    Object.keys(map).forEach(function (studentId) {
      var teacher = map[studentId];
      if (!Array.isArray(teacher)) return;

      var student = baseStudent(studentId);
      var journal = rawArray(attendanceOverrides, studentId);
      if (!journal) {
        attendanceOverrides[studentId] = seedMarks(student);
        journal = attendanceOverrides[studentId];
      }

      COMMON_INDEX.forEach(function (journalIndex, position) {
        var mark = teacher[position];
        if (ATT_ORDER.indexOf(mark) === -1) return;
        if (journal[journalIndex] !== mark) {
          journal[journalIndex] = mark;
          changed = true;
        }
      });
    });

    if (changed) store.set("journalAttendance", attendanceOverrides);
  }

  function cycleMark(studentId, index) {
    var marks = marksFor(studentId);
    var current = marks[index];
    var order = current ? ATT_ORDER[(ATT_ORDER.indexOf(current) + 1) % ATT_ORDER.length] : "p";
    setMark(studentId, index, order);
    toast(DATES[index].label + "." + String(DATES[index].month).padStart(2, "0") + " · " + ATT_LABEL[order]);
  }

  function setGrade(studentId, index, value) {
    var grades = gradesFor(studentId);
    grades[index] = value;
    gradeOverrides[studentId] = grades;
    store.set("journalGrades", gradeOverrides);
    render();
  }

  /* ---------- поповер ---------- */

  var popover = null;
  var scrim = null;
  var popTrigger = null;
  var popStudent = null;
  var popIndex = -1;

  function openPopover(trigger, studentId, index) {
    if (!popover) popover = $("#journalPopover");
    if (!scrim) scrim = $("#journalScrim");
    if (!popover) return;

    var student = baseStudent(studentId);
    if (!student) return;

    var marks = marksFor(studentId);
    var grades = gradesFor(studentId);
    var mark = marks[index];
    var grade = grades[index];
    var date = DATES[index];

    popTrigger = trigger;
    popStudent = studentId;
    popIndex = index;

    var gradeButtons = [5, 4, 3, 2]
      .map(function (value) {
        return (
          '<button type="button" class="jpop__grade' + (grade === value ? " is-active" : "") + '" ' +
          'data-grade="' + value + '" title="' + esc(GRADE_LABEL[value]) + '">' + value + "</button>"
        );
      })
      .join("");

    var attButtons = ATT_ORDER.map(function (value) {
      return (
        '<button type="button" class="jpop__att-btn' + (mark === value ? " is-active" : "") + '" ' +
        'data-att="' + value + '">' +
        '<i class="jatt--' + value + '">' + ATT_LETTER[value] + "</i>" +
        "<span>" + esc(ATT_LABEL[value]) + "</span>" +
        "</button>"
      );
    }).join("");

    popover.innerHTML =
      '<div class="jpop__head">' +
      "<div>" +
      "<strong>" + esc(student.name) + "</strong>" +
      "<span>" + esc(date.label) + "." + String(date.month).padStart(2, "0") + " · " + esc(date.day) + "</span>" +
      "</div>" +
      '<button type="button" class="jpop__close" data-close aria-label="Закрыть">×</button>' +
      "</div>" +
      '<div class="jpop__group">' +
      '<span class="jpop__label">Оценка</span>' +
      '<div class="jpop__grades">' +
      gradeButtons +
      '<button type="button" class="jpop__grade jpop__clear" data-grade="" title="Убрать оценку">×</button>' +
      "</div>" +
      "</div>" +
      '<div class="jpop__group">' +
      '<span class="jpop__label">Посещаемость</span>' +
      '<div class="jpop__att">' + attButtons + "</div>" +
      "</div>" +
      '<p class="jpop__hint">Изменения сохраняются сразу</p>';

    popover.hidden = false;
    if (scrim) scrim.hidden = false;
    document.body.classList.add("jpop-open");

    placePopover(trigger);

    var active = popover.querySelector(".jpop__grade.is-active, .jpop__att-btn.is-active");
    if (active) active.focus({ preventScroll: true });
  }

  function placePopover(trigger) {
    if (!popover) return;

    popover.style.left = "0px";
    popover.style.top = "0px";

    var rect = trigger.getBoundingClientRect();
    var width = popover.offsetWidth || 292;
    var height = popover.offsetHeight || 240;
    var margin = 10;

    var placement = "bottom";
    var top = rect.bottom + margin;

    if (top + height > window.innerHeight - 12 && rect.top - height - margin > 12) {
      placement = "top";
      top = rect.top - height - margin;
    }

    var left = rect.left + rect.width / 2 - width / 2;
    left = Math.max(10, Math.min(left, window.innerWidth - width - 10));

    popover.dataset.placement = placement;
    popover.style.left = left + "px";
    popover.style.top = Math.max(10, top) + "px";
    popover.style.setProperty("--arrow-x", rect.left + rect.width / 2 - left + "px");
  }

  function closePopover() {
    if (popover) popover.hidden = true;
    if (scrim) scrim.hidden = true;
    document.body.classList.remove("jpop-open");
    popTrigger = null;
    popStudent = null;
    popIndex = -1;
  }

  /* ---------- события ---------- */

  function initEvents() {
    var body = $("#journalBody");

    if (body) {
      body.addEventListener("click", function (event) {
        var button = event.target.closest("[data-action]");
        if (!button) return;

        var studentId = button.getAttribute("data-student");
        var index = Number(button.getAttribute("data-col"));
        var action = button.getAttribute("data-action");

        if (action === "attend") {
          cycleMark(studentId, index);
          return;
        }

        if (action === "grade") {
          openPopover(button, studentId, index);
        }
      });
    }

    if (!popover) popover = $("#journalPopover");
    if (!scrim) scrim = $("#journalScrim");

    if (popover) {
      popover.addEventListener("click", function (event) {
        if (event.target.closest("[data-close]")) {
          closePopover();
          return;
        }

        var gradeBtn = event.target.closest("[data-grade]");
        if (gradeBtn && popStudent) {
          var raw = gradeBtn.getAttribute("data-grade");
          var value = raw === "" ? null : Number(raw);
          setGrade(popStudent, popIndex, value);
          toast(value ? GRADE_LABEL[value] + " · оценка " + value : "Оценка убрана");
          closePopover();
          return;
        }

        var attBtn = event.target.closest("[data-att]");
        if (attBtn && popStudent) {
          var mark = attBtn.getAttribute("data-att");
          setMark(popStudent, popIndex, mark);
          toast(ATT_LABEL[mark]);
          closePopover();
        }
      });
    }

    if (scrim) {
      scrim.addEventListener("click", closePopover);
    }

    document.addEventListener("click", function (event) {
      if (!popover || popover.hidden) return;
      var target = event.target;
      if (popover.contains(target)) return;
      if (popTrigger && popTrigger.contains(target)) return;
      closePopover();
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && popover && !popover.hidden) closePopover();
    });

    window.addEventListener("resize", function () {
      if (popover && !popover.hidden && popTrigger) placePopover(popTrigger);
    });

    window.addEventListener("scroll", function () {
      if (popover && !popover.hidden) closePopover();
    }, true);

    var search = $("#journalSearch");
    if (search) {
      search.addEventListener("input", render);
    }

    var print = $("#journalBtnPrint");
    if (print) {
      print.addEventListener("click", function () {
        closePopover();
        window.print();
      });
    }

    var excel = $("#journalBtnExcel");
    if (excel) {
      excel.addEventListener("click", exportCsv);
    }

    var up = $("#journalBtnUp");
    if (up) {
      up.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    window.addEventListener("storage", function (event) {
      if (!event.key) return;
      if (event.key === "bamboo:journalAttendance") {
        attendanceOverrides = readOverrides("journalAttendance");
        render();
      } else if (event.key === "bamboo:journalGrades") {
        gradeOverrides = readOverrides("journalGrades");
        render();
      } else if (event.key === "bamboo:attendance") {
        mergeTeacherAttendance();
        render();
      }
    });
  }

  /* ---------- экспорт ---------- */

  function csvCell(value) {
    return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var students = (window.ZH && window.ZH.students) || [];
    var header = ["Ученик"].concat(
      DATES.map(function (date) {
        return date.label + "." + String(date.month).padStart(2, "0");
      })
    ).concat(["Средний балл", "Пропуски"]);

    var lines = [header.map(csvCell).join(";")];

    students.forEach(function (student) {
      var marks = marksFor(student.id);
      var grades = gradesFor(student.id);

      var cells = DATES.map(function (_, index) {
        var grade = grades[index];
        var mark = marks[index];
        var parts = [];
        if (grade != null) parts.push(String(grade));
        if (mark) parts.push(ATT_LETTER[mark]);
        return parts.join(" ");
      });

      var average = averageGrade(grades);
      lines.push(
        [student.name]
          .concat(cells)
          .concat([average ? average.toFixed(1).replace(".", ",") : "", missedCount(marks) || ""])
          .map(csvCell)
          .join(";")
      );
    });

    var blob = new Blob(["\ufeff" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "bamboo-journal-2026-12.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);

    toast("Таблица выгружена в CSV — откроется в Excel");
  }

  /* ---------- запуск ---------- */

  function init() {
    var teacher = window.ZHAuth && ZHAuth.currentTeacher ? ZHAuth.currentTeacher() : null;
    var name = (teacher && teacher.name) || (window.ZH && ZH.teacher && ZH.teacher.name) || "";
    var teacherEl = $("#journalTeacher");
    if (teacherEl && name) teacherEl.textContent = name;

    closePopover();
    renderHead();
    render();
    initEvents();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
