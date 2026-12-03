(function () {
  'use strict';
  const api = window.NexusDesktop;
  if (!api || typeof api.chooseWorkspace !== 'function') return;
  const root = document.querySelector('main.main');
  if (!root) return;
  const style = document.createElement('style');
  style.textContent = '#nxDesk{margin:18px 0 24px;border:1px solid #20c9f544;border-radius:17px;padding:18px;background:linear-gradient(145deg,#14243a,#0d1728);box-shadow:0 12px 30px #0003}#nxDesk .nx-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}#nxDesk .nx-workspace{display:grid;grid-template-columns:minmax(190px,.8fr) minmax(0,1.2fr);gap:12px;margin-top:14px}#nxDesk .nx-files,#nxDesk .nx-editor{min-width:0;border:1px solid #ffffff14;border-radius:12px;background:#091321;padding:12px}#nxDesk .nx-file{display:flex;align-items:center;gap:8px;width:100%;text-align:left;border:0;border-radius:8px;padding:9px;background:transparent;color:#dce8fb;cursor:pointer;overflow-wrap:anywhere}#nxDesk .nx-file:hover,#nxDesk .nx-file.active{background:#1b3550}#nxDesk textarea{width:100%;min-height:280px;resize:vertical;background:#080f1c;color:#e7f0ff;border:1px solid #2a3c56;border-radius:9px;padding:12px;font:12px/1.6 ui-monospace,monospace}#nxDesk input{max-width:100%;background:#080f1c;color:#e7f0ff;border:1px solid #2a3c56;border-radius:9px;padding:9px}#nxDesk .nx-status{min-height:22px;margin-top:9px;color:#9eb2cd;font-size:12px}#nxDesk .nx-meta{font-size:11px;color:#91a0ba;overflow-wrap:anywhere}@media(max-width:760px){#nxDesk .nx-workspace{grid-template-columns:1fr}#nxDesk textarea{min-height:190px}}';
  document.head.appendChild(style);
  const panel = document.createElement('section');
  panel.id = 'nxDesk';
  panel.innerHTML = [
    '<div class="nx-head"><div><div class="eyebrow">WINDOWS WORKSPACE</div><strong>Редактор файлов проекта</strong><div class="nx-meta" id="nxDeskPath">Рабочая папка не выбрана</div></div>',
    '<div class="actions" style="margin:0"><button class="btn" id="nxDeskChoose" type="button">Выбрать папку</button><button class="btn secondary" id="nxDeskRefresh" type="button" disabled>Обновить</button><button class="btn secondary" id="nxDeskCheck" type="button">Проверить среду сборки</button><button class="btn secondary" id="nxDeskSandbox" type="button">Проверить песочницу</button><button class="btn secondary" id="nxDeskPreflight" type="button" disabled>Проверить проект</button><button class="btn secondary" id="nxDeskSnapshot" type="button" disabled>Подготовить копию</button><button class="btn secondary" id="nxDeskPolicy" type="button" disabled>Проверить допуск сборки</button><button class="btn secondary" id="nxDeskCleanup" type="button" disabled>Удалить копию</button></div></div>',
    '<div class="nx-workspace"><div class="nx-files"><div class="nx-head"><b>Файлы проекта</b><button class="btn secondary" id="nxDeskUp" type="button" disabled>↑</button></div>',
    '<div class="nx-meta" id="nxDeskFolder">Корень проекта</div><div id="nxDeskList" style="margin-top:8px"><div class="nx-meta">Выбери папку, чтобы увидеть её содержимое.</div></div>',
    '<div style="display:flex;gap:6px;margin-top:12px"><input id="nxDeskNewName" placeholder="имя-файла.txt" aria-label="Имя нового файла"><button class="btn secondary" id="nxDeskNew" type="button" disabled>＋</button></div></div>',
    '<div class="nx-editor"><div class="nx-head"><b id="nxDeskFile">Редактор</b><button class="btn" id="nxDeskSave" type="button" disabled>Сохранить</button></div>',
    '<div class="nx-meta" id="nxDeskHint">Выбери текстовый файл слева или создай новый.</div><textarea id="nxDeskContent" spellcheck="false" placeholder="Содержимое файла…" disabled></textarea></div></div>',
    '<div class="nx-status" id="nxDeskStatus" role="status" aria-live="polite">Доступ к файлам ограничен выбранной рабочей папкой.</div><div class="nx-meta" id="nxDeskToolchain" role="status" aria-live="polite">Среда сборки ещё не проверялась.</div>',
    '<div class="nx-editor" style="margin-top:14px"><div class="nx-head"><b>Локальная AI-модель · Windows</b><span class="nx-meta" id="nxModelState">Модель не загружена</span></div><div class="actions" style="margin:10px 0"><button class="btn secondary" id="nxModelChoose" type="button">Выбрать GGUF</button><button class="btn secondary" id="nxRuntimeChoose" type="button">Выбрать llama-cli.exe</button><button class="btn" id="nxModelLoad" type="button">Проверить GGUF</button><button class="btn secondary" id="nxModelUnload" type="button" disabled>Сбросить</button><button class="btn secondary" id="nxModelCancel" type="button" disabled>Отменить генерацию</button></div><div class="nx-meta" id="nxModelFiles">Нужно выбрать GGUF-файл и локальный исполняемый файл llama.cpp.</div><textarea id="nxModelPrompt" placeholder="Напиши задачу для локальной модели…" style="min-height:100px"></textarea><div class="actions"><button class="btn" id="nxModelRun" type="button" disabled>Отправить модели</button></div><pre id="nxModelOutput" class="nx-meta" style="white-space:pre-wrap;max-height:240px;overflow:auto">Ответ модели появится здесь.</pre></div>'
  ].join('');
  const top = root.querySelector('.top');
  if (top && top.nextSibling) root.insertBefore(panel, top.nextSibling); else root.prepend(panel);
  const $ = (id) => panel.querySelector('#' + id);
  let workspace = null, currentDir = '.', selectedFile = null, dirty = false;
  const status = (message) => { $('nxDeskStatus').textContent = message; };
  function parentDir(value) {
    if (value === '.' || !value) return '.';
    const parts = value.split('/').filter(Boolean); parts.pop();
    return parts.length ? parts.join('/') : '.';
  }
  function joinPath(base, name) { return base === '.' ? name : base + '/' + name; }
  async function refresh() {
    if (!workspace) return;
    $('nxDeskList').textContent = 'Загружаю…';
    try {
      const entries = await api.listWorkspace(currentDir);
      $('nxDeskFolder').textContent = currentDir === '.' ? 'Корень проекта' : currentDir;
      $('nxDeskUp').disabled = currentDir === '.';
      $('nxDeskList').replaceChildren();
      if (!entries.length) {
        const empty = document.createElement('div'); empty.className = 'nx-meta';
        empty.textContent = 'Папка пуста.'; $('nxDeskList').append(empty);
      }
      entries.sort((a, b) => a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1);
      for (const entry of entries) {
        const button = document.createElement('button'); button.type = 'button';
        button.className = 'nx-file' + (selectedFile === joinPath(currentDir, entry.name) ? ' active' : '');
        button.textContent = (entry.type === 'directory' ? '📁 ' : '📄 ') + entry.name;
        button.title = entry.type === 'file' ? entry.size + ' байт' : 'Открыть папку';
        button.addEventListener('click', () => entry.type === 'directory'
          ? openDirectory(joinPath(currentDir, entry.name)) : openFile(joinPath(currentDir, entry.name)));
        $('nxDeskList').append(button);
      }
      $('nxDeskNew').disabled = false;
      status('Элементов в папке: ' + entries.length);
    } catch (error) { $('nxDeskList').textContent = 'Не удалось прочитать папку.'; status('Ошибка списка: ' + error.message); }
  }
  async function openDirectory(relative) {
    if (dirty && !window.confirm('Есть несохранённые изменения. Перейти без сохранения?')) return;
    currentDir = relative; selectedFile = null; dirty = false;
    $('nxDeskContent').value = ''; $('nxDeskContent').disabled = true; $('nxDeskSave').disabled = true;
    $('nxDeskFile').textContent = 'Редактор'; await refresh();
  }
  async function openFile(relative) {
    if (dirty && !window.confirm('Есть несохранённые изменения. Открыть другой файл без сохранения?')) return;
    try {
      status('Читаю ' + relative + '…');
      const result = await api.readWorkspaceFile(relative);
      selectedFile = relative; currentDir = parentDir(relative); dirty = false;
      $('nxDeskContent').value = result.content; $('nxDeskContent').disabled = false; $('nxDeskSave').disabled = false;
      $('nxDeskFile').textContent = relative.split('/').pop();
      $('nxDeskHint').textContent = relative + ' · UTF-8 · максимум 1 МБ';
      await refresh();
    } catch (error) { status('Не удалось открыть файл: ' + error.message); }
  }
  const modelState = $('nxModelState'), modelFiles = $('nxModelFiles'), modelOutput = $('nxModelOutput');
  let ggufSelected = false, runtimeSelected = false, modelReady = false, modelBusy = false, modelGenerating = false;
  function renderModelState() {
    modelState.textContent = modelReady ? 'GGUF проверена · готова к запуску' : 'GGUF ещё не проверена';
    $('nxModelRun').disabled = !modelReady || modelBusy;
    $('nxModelCancel').disabled = !modelGenerating;
    $('nxModelLoad').disabled = modelBusy || !ggufSelected || !runtimeSelected;
    $('nxModelUnload').disabled = !modelReady || modelBusy;
    $('nxModelChoose').disabled = modelBusy;
    $('nxRuntimeChoose').disabled = modelBusy;
  }
  async function refreshModelStatus() {
    try {
      const state = await api.getLocalModelStatus();
      ggufSelected = state.modelSelected;
      runtimeSelected = state.runtimeSelected;
      modelReady = state.ready;
      modelFiles.textContent = 'Модель: ' + (state.modelName || 'не выбрана') +
        ' · Runtime: ' + (state.runtimeName || 'не выбран') +
        ' · Сеть: отключена';
      renderModelState();
    } catch (error) { modelState.textContent = 'Статус недоступен: ' + error.message; }
  }
  $('nxModelChoose').addEventListener('click', async () => {
    try { const result = await api.selectGgufModel(); if (!result.canceled) { ggufSelected = true; modelFiles.textContent = 'Модель выбрана: ' + result.name; modelReady = false; } }
    catch (error) { modelOutput.textContent = 'Ошибка выбора модели: ' + error.message; }
    renderModelState();
  });
  $('nxRuntimeChoose').addEventListener('click', async () => {
    try { const result = await api.selectLlamaRuntime(); if (!result.canceled) { runtimeSelected = true; modelFiles.textContent = 'Runtime выбран: ' + result.name; modelLoaded = false; } }
    catch (error) { modelOutput.textContent = 'Ошибка выбора runtime: ' + error.message; }
    renderModelState();
  });
  $('nxModelLoad').addEventListener('click', async () => {
    modelBusy = true; renderModelState(); modelOutput.textContent = 'Проверяю заголовок и целостность GGUF…';
    try {
      const result = await api.loadLocalModel();
      modelReady = true;
      modelFiles.textContent = result.name + ' · GGUF v' + result.version + ' · ' + (result.sizeBytes / 1073741824).toFixed(2) + ' ГБ · offline';
      modelOutput.textContent = 'GGUF прошла проверку. При каждом запросе llama.cpp запустит отдельный процесс и загрузит модель в память.';
    } catch (error) { modelLoaded = false; modelOutput.textContent = 'Не удалось загрузить модель: ' + error.message; }
    finally { modelBusy = false; renderModelState(); }
  });
  $('nxModelRun').addEventListener('click', async () => {
    const prompt = $('nxModelPrompt').value;
    if (!prompt.trim()) { modelOutput.textContent = 'Сначала введи задачу.'; return; }
    modelBusy = true; modelGenerating = true; renderModelState(); modelOutput.textContent = 'Локальная модель выполняет запрос…';
    try {
      const result = await api.generateLocalModel(prompt);
      modelOutput.textContent = result.text || '(Модель вернула пустой ответ)';
    } catch (error) { modelOutput.textContent = 'Ошибка генерации: ' + error.message; }
    finally { modelBusy = false; modelGenerating = false; await refreshModelStatus(); }
  });
  $('nxModelCancel').addEventListener('click', async () => {
    try { await api.cancelLocalGeneration(); modelOutput.textContent = 'Запрос на отмену отправлен…'; }
    catch (error) { modelOutput.textContent = 'Не удалось отменить генерацию: ' + error.message; }
  });
  $('nxModelUnload').addEventListener('click', async () => {
    modelBusy = true; renderModelState();
    try { await api.unloadLocalModel(); modelReady = false; modelOutput.textContent = 'Проверка модели сброшена.'; }
    catch (error) { modelOutput.textContent = 'Ошибка выгрузки: ' + error.message; }
    finally { modelBusy = false; renderModelState(); }
  });
  refreshModelStatus();

  $('nxDeskChoose').addEventListener('click', async () => {
    if (dirty && !window.confirm('Есть несохранённые изменения. Сменить рабочую папку без сохранения?')) return;
    try {
      const result = await api.chooseWorkspace(); if (result.canceled) return;
      workspace = result; currentDir = '.'; selectedFile = null; dirty = false;
      $('nxDeskPath').textContent = result.path || result.name;
      $('nxDeskContent').value = ''; $('nxDeskContent').disabled = true; $('nxDeskSave').disabled = true;
      $('nxDeskRefresh').disabled = false; $('nxDeskPreflight').disabled = false; $('nxDeskSnapshot').disabled = false; status('Рабочая папка выбрана: ' + result.name); await refresh();
    } catch (error) { status('Не удалось выбрать папку: ' + error.message); }
  });
  $('nxDeskRefresh').addEventListener('click', refresh);
  $('nxDeskCheck').addEventListener('click', async () => {
    $('nxDeskCheck').disabled = true; $('nxDeskToolchain').textContent = 'Проверяю наличие Java, Android SDK и Gradle Wrapper…';
    try {
      const result = await api.checkBuildEnvironment();
      const yes = (item) => item.ready ? 'найдено' : 'не найдено';
      $('nxDeskToolchain').textContent = 'Java: ' + yes(result.java) + (result.java.version ? ' (' + result.java.version + ')' : '') +
        ' · Android SDK: ' + yes(result.androidSdk) + ' · Gradle Wrapper: ' + yes(result.gradleWrapper) +
        (result.ready ? ' · предварительная проверка пройдена' : ' · настрой среду и повтори проверку') +
        ' · запуск команд не выполнялся.';
    } catch (error) { $('nxDeskToolchain').textContent = 'Ошибка проверки: ' + error.message; }
    finally { $('nxDeskCheck').disabled = false; }
  });

  $('nxDeskSandbox').addEventListener('click', async () => {
    $('nxDeskSandbox').disabled = true;
    $('nxDeskToolchain').textContent = 'Проверяю наличие Windows Sandbox…';
    try {
      const result = await api.checkSandboxCapability();
      $('nxDeskToolchain').textContent = (result.executableFound
        ? 'Windows Sandbox: исполняемый файл найден.'
        : 'Windows Sandbox: исполняемый файл не найден.') + ' ' + result.reason +
        ' Автоматическая сборка остаётся заблокированной до подтверждения изоляции.';
    } catch (error) {
      $('nxDeskToolchain').textContent = 'Не удалось проверить Windows Sandbox: ' + error.message;
    } finally {
      $('nxDeskSandbox').disabled = false;
    }
  });

  $('nxDeskPreflight').addEventListener('click', async () => {
    $('nxDeskPreflight').disabled = true;
    $('nxDeskToolchain').textContent = 'Проверяю структуру проекта, Gradle Wrapper, ссылки и ограничения размера…';
    try {
      const result = await api.preflightWorkspace();
      const sizeMb = (result.totalBytes / (1024 * 1024)).toFixed(1);
      if (result.structurallyReady) {
        $('nxDeskToolchain').textContent = 'Структура проекта корректна: ' + result.files + ' файлов · ' + sizeMb +
          ' МБ. Символические ссылки не обнаружены. Это только предварительная проверка — код не запускался, проект не копировался и сборка не выполнялась.';
      } else {
        $('nxDeskToolchain').textContent = 'Проверка проекта выявила проблемы: ' + result.blockers.join(' · ') +
          '. Код не запускался, проект не копировался.';
      }
    } catch (error) { $('nxDeskToolchain').textContent = 'Ошибка проверки проекта: ' + error.message; }
    finally { $('nxDeskPreflight').disabled = false; }
  });
  $('nxDeskSnapshot').addEventListener('click', async () => {
    if (!workspace) return;
    if (!window.confirm('Создать отдельную временную копию проекта? Исходные файлы останутся без изменений. Код проекта запускаться не будет.')) return;
    $('nxDeskSnapshot').disabled = true;
    $('nxDeskToolchain').textContent = 'Создаю изолированную временную копию проекта…';
    try {
      const result = await api.createWorkspaceSnapshot();
      $('nxDeskCleanup').disabled = false; $('nxDeskPolicy').disabled = false; $('nxDeskSnapshot').disabled = true;
      $('nxDeskToolchain').textContent = 'Временная копия готова: ' + result.files + ' файлов · ' +
        (result.totalBytes / (1024 * 1024)).toFixed(1) + ' МБ · SHA-256: ' + result.sha256 +
        '. Команды не запускались, сборка не выполнялась.';
    } catch (error) {
      $('nxDeskToolchain').textContent = 'Не удалось подготовить копию: ' + error.message;
      $('nxDeskSnapshot').disabled = false;
    }
  });
  $('nxDeskPolicy').addEventListener('click', async () => {
    if (!window.confirm('Подтвердить разовую проверку допуска для assembleDebug? Это не запускает Gradle и не выполняет код проекта.')) return;
    $('nxDeskPolicy').disabled = true;
    $('nxDeskToolchain').textContent = 'Проверяю условия безопасной сборки…';
    try {
      const result = await api.checkBuildPolicy(true);
      if (result.allowed) {
        $('nxDeskToolchain').textContent = 'Допуск проверен для assembleDebug. Сеть отключена. Исполнение не запускалось: исполнитель Gradle ещё не подключён.';
      } else {
        $('nxDeskToolchain').textContent = 'Сборка заблокирована политикой безопасности: ' + result.reasons.join(' · ') +
          ' Исполнение Gradle не запускалось.';
      }
    } catch (error) {
      $('nxDeskToolchain').textContent = 'Не удалось проверить допуск: ' + error.message;
    } finally {
      $('nxDeskPolicy').disabled = false;
    }
  });
  $('nxDeskCleanup').addEventListener('click', async () => {
    $('nxDeskCleanup').disabled = true;
    try {
      const result = await api.cleanupWorkspaceSnapshot();
      $('nxDeskPolicy').disabled = true; $('nxDeskSnapshot').disabled = !workspace;
      $('nxDeskToolchain').textContent = result.existed ? 'Временная копия удалена.' : 'Временной копии уже нет.';
      $('nxDeskSnapshot').disabled = !workspace;
    } catch (error) {
      $('nxDeskToolchain').textContent = 'Ошибка очистки временной копии: ' + error.message;
      $('nxDeskCleanup').disabled = false;
    }
  });
  $('nxDeskUp').addEventListener('click', () => openDirectory(parentDir(currentDir)));
  $('nxDeskContent').addEventListener('input', () => { dirty = true; status('Есть несохранённые изменения.'); });
  $('nxDeskSave').addEventListener('click', async () => {
    if (!selectedFile) return;
    $('nxDeskSave').disabled = true;
    try {
      const result = await api.writeWorkspaceFile(selectedFile, $('nxDeskContent').value);
      dirty = false; status('Сохранено: ' + result.path + ' · ' + result.bytes + ' байт'); await refresh();
    } catch (error) { status('Ошибка сохранения: ' + error.message); }
    finally { $('nxDeskSave').disabled = !selectedFile; }
  });
  $('nxDeskNew').addEventListener('click', async () => {
    const name = $('nxDeskNewName').value.trim();
    if (!name || name === '.' || name === '..' || /[\\/]/.test(name)) {
      status('Укажи имя файла без символов / и \\.'); return;
    }
    const relative = joinPath(currentDir, name);
    try {
      await api.writeWorkspaceFile(relative, ''); $('nxDeskNewName').value = '';
      status('Создан файл: ' + relative); await openFile(relative);
    } catch (error) { status('Не удалось создать файл: ' + error.message); }
  });
  api.getWorkspaceStatus().then((result) => {
    if (result && result.state === 'selected') status('Папка уже выбрана. Нажми «Выбрать папку», чтобы открыть её.');
  }).catch(() => {});
})();