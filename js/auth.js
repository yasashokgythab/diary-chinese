/* =========================================================
   Вход учеников, сессия и локальные пароли
   Демо-режим: пароли хранятся в localStorage без сервера.
   ========================================================= */

(function () {
  "use strict";

  var store = ZHUI.store;

  var KEYS = {
    session: "session",
    credentials: "credentials",
    profiles: "profiles",
  };

  function baseStudents() {
    return (window.ZH && window.ZH.students) || [];
  }

  function teacherInfo() {
    return (window.ZH && window.ZH.teacher) || {};
  }

  function rawSession() {
    return store.get(KEYS.session, null);
  }

  function isTeacherSession(value) {
    return !!value && value.role === "teacher";
  }

  function profileOverrides() {
    var value = store.get(KEYS.profiles, {});
    return value && typeof value === "object" ? value : {};
  }

  function merged(student) {
    var map = profileOverrides();
    var patch = map[student.id];
    return Object.assign({}, student, patch && typeof patch === "object" ? patch : {});
  }

  function students() {
    return baseStudents().map(merged);
  }

  function find(id) {
    return students().filter(function (student) {
      return student.id === id;
    })[0] || null;
  }

  function overrides() {
    var value = store.get(KEYS.credentials, {});
    return value && typeof value === "object" ? value : {};
  }

  function passwordOf(id) {
    var map = overrides();
    if (Object.prototype.hasOwnProperty.call(map, id)) {
      return String(map[id] == null ? "" : map[id]);
    }
    var student = find(id);
    return student ? String(student.password || "") : "";
  }

  function hasPassword(id) {
    return passwordOf(id).length > 0;
  }

  function setPassword(id, value) {
    var map = overrides();
    map[id] = String(value == null ? "" : value).trim();
    store.set(KEYS.credentials, map);
  }

  function clearPassword(id) {
    var map = overrides();
    delete map[id];
    store.set(KEYS.credentials, map);
  }

  function teacherPassword() {
    var map = overrides();
    if (Object.prototype.hasOwnProperty.call(map, "teacher")) {
      return String(map.teacher == null ? "" : map.teacher);
    }
    return String(teacherInfo().password || "");
  }

  function setTeacherPassword(value) {
    var map = overrides();
    map.teacher = String(value == null ? "" : value).trim();
    store.set(KEYS.credentials, map);
  }

  function loginTeacher(password) {
    var expected = teacherPassword();
    if (!expected) {
      return { ok: false, message: "Пароль учителя не задан. Откройте доступы и сохраните пароль." };
    }
    if (String(password) !== expected) {
      return { ok: false, message: "Неверный пароль учителя. Проверьте раскладку и попробуйте ещё раз." };
    }

    var t = teacherInfo();
    store.set(KEYS.session, {
      role: "teacher",
      id: "teacher",
      name: t.name || "Учитель",
      hanzi: t.hanzi || "老师",
      signedAt: new Date().toISOString(),
    });
    return { ok: true, teacher: t };
  }

  function setProfile(id, patch) {
    var map = profileOverrides();
    var current = map[id] && typeof map[id] === "object" ? map[id] : {};

    ["name", "hanzi", "pinyin"].forEach(function (key) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) return;
      var value = String(patch[key] == null ? "" : patch[key]).trim();
      if (value) {
        current[key] = value;
      } else {
        delete current[key];
      }
    });

    if (Object.keys(current).length) {
      map[id] = current;
    } else {
      delete map[id];
    }
    store.set(KEYS.profiles, map);
  }

  function withAccess() {
    return students().filter(function (student) {
      return hasPassword(student.id);
    });
  }

  function pending() {
    return students().filter(function (student) {
      return !hasPassword(student.id);
    });
  }

  function login(id, password) {
    var student = find(id);
    if (!student) {
      return { ok: false, message: "Ученик не найден. Обновите страницу и попробуйте снова." };
    }
    if (!hasPassword(id)) {
      return { ok: false, message: "Для этого имени ещё не задан пароль. Обратитесь к преподавателю." };
    }
    if (String(password) !== passwordOf(id)) {
      return { ok: false, message: "Неверный пароль. Проверьте раскладку и попробуйте ещё раз." };
    }

    store.set(KEYS.session, {
      role: "student",
      id: student.id,
      name: student.name,
      hanzi: student.hanzi,
      signedAt: new Date().toISOString(),
    });

    return { ok: true, student: student };
  }

  function session() {
    var value = rawSession();
    if (!value || isTeacherSession(value)) return null;
    if (!value.id) return null;
    return find(value.id) || null;
  }

  function current() {
    return session();
  }

  function currentTeacher() {
    var value = rawSession();
    if (!isTeacherSession(value)) return null;
    return Object.assign({}, teacherInfo(), value);
  }

  function logout() {
    store.remove(KEYS.session);
  }

  function requireStudent() {
    var student = session();
    if (!student || !hasPassword(student.id)) {
      logout();
      window.location.replace("login.html");
      return null;
    }
    return student;
  }

  function requireTeacher() {
    var teacher = currentTeacher();
    if (!teacher) {
      logout();
      window.location.replace("login.html?role=teacher");
      return null;
    }
    return teacher;
  }

  function firstName(student) {
    if (!student || !student.name) return "";
    var parts = String(student.name).trim().split(/\s+/);
    return parts.length > 1 ? parts[parts.length - 1] : parts[0];
  }

  function initials(student) {
    if (!student) return "?";
    return (student.hanzi || student.name || "?").slice(0, 1);
  }

  function initLogout() {
    document.addEventListener("click", function (event) {
      var trigger = event.target.closest("[data-logout]");
      if (!trigger) return;
      event.preventDefault();
      logout();
      window.location.href = "login.html";
    });
  }

  initLogout();

  window.ZHAuth = {
    students: students,
    find: find,
    passwordOf: passwordOf,
    hasPassword: hasPassword,
    setPassword: setPassword,
    clearPassword: clearPassword,
    teacherPassword: teacherPassword,
    setTeacherPassword: setTeacherPassword,
    loginTeacher: loginTeacher,
    setProfile: setProfile,
    withAccess: withAccess,
    pending: pending,
    login: login,
    session: session,
    current: current,
    currentTeacher: currentTeacher,
    logout: logout,
    requireStudent: requireStudent,
    requireTeacher: requireTeacher,
    firstName: firstName,
    initials: initials,
  };
})();
