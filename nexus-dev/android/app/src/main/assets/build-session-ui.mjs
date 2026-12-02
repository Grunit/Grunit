(function (root) {
  "use strict";
  const LABELS = Object.freeze({ idle:"Ожидание", preparing:"Подготовка", running:"Сборка Gradle", verifying:"Проверка APK", succeeded:"Успешно", failed:"Ошибка", cancelled:"Отменено" });
  function buildSessionView(session) {
    if (!session || !Object.prototype.hasOwnProperty.call(LABELS, session.state)) throw new Error("Unknown build session state");
    const raw = Number(session.progress);
    const progress = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw)) : 0;
    const success = session.state === "succeeded" && typeof session.artifact === "string" && session.artifact.trim().length > 0;
    return Object.freeze({
      stateLabel: LABELS[session.state],
      title: success ? "APK проверен" : session.state === "failed" ? "Сборка завершилась ошибкой" : session.state === "cancelled" ? "Сборка отменена" : session.state === "idle" ? "Исполнитель Gradle не подключён" : "Сборка проекта",
      phase: String(session.phase || "—").slice(0, 80),
      progress: success ? 100 : session.state === "verifying" ? Math.max(90, progress) : Math.min(89, progress),
      note: success ? "Сессия завершена и содержит ссылку на проверенный артефакт." : session.failure ? String(session.failure).slice(0, 1000) : session.state === "idle" ? "Экран показывает только подтверждённый статус. Реальный запуск Gradle из приложения ещё не подключён." : "Статус обновлён менеджером сборки; APK не считается готовым до завершения проверки.",
      artifact: success ? session.artifact.trim() : null
    });
  }
  function renderBuildSession(container, session) {
    if (!container) return null;
    const view = buildSessionView(session);
    const set = (id, value) => { const node = container.querySelector("#" + id); if (node) node.textContent = value; };
    set("buildSessionTitle", view.title);
    set("buildSessionPhase", view.phase);
    set("buildSessionState", view.stateLabel.toUpperCase());
    set("buildSessionProgressText", view.progress + "% · " + (view.progress === 100 ? "Проверка завершена" : "Текущий прогресс"));
    set("buildSessionNote", view.note);
    const bar = container.querySelector("#buildSessionProgress");
    if (bar) bar.style.width = view.progress + "%";
    const artifact = container.querySelector("#buildSessionArtifact");
    if (artifact) {
      artifact.replaceChildren();
      artifact.style.display = view.artifact ? "block" : "none";
      if (view.artifact) artifact.textContent = "Проверенный артефакт: " + view.artifact;
    }
    return view;
  }
  const api = Object.freeze({ buildSessionView, renderBuildSession });
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) {
    root.NexusBuildSessionUI = api;
    const render = function () {
      const panel = root.document && root.document.getElementById("buildSessionPanel");
      if (panel) renderBuildSession(panel, { state:"idle", progress:0, phase:"queued", artifact:null, failure:null });
    };
    if (root.document) {
      if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", render, { once:true });
      else render();
    }
  }
})(typeof window !== "undefined" ? window : null);
