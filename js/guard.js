/* Быстрая проверка сессии до отрисовки закрытых страниц. */
(function () {
  "use strict";
  try {
    var raw = localStorage.getItem("bamboo:session");
    if (!raw) {
      window.location.replace("login.html");
      return;
    }
    var session = JSON.parse(raw);
    if (!session || !session.id || session.role === "teacher" || !/^s\d+$/.test(session.id)) {
      window.location.replace("login.html");
    }
  } catch (error) {
    window.location.replace("login.html");
  }
})();
