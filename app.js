/* JARVIS 1.2 — voz mejorada y personalidad configurable */
"use strict";

const $ = id => document.getElementById(id);
const KEYS = {
  notes: "jarvis-v3-notes",
  tasks: "jarvis-v3-tasks",
  chat: "jarvis-v3-chat",
  settings: "jarvis-v3-settings"
};

const safeRead = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return value ?? fallback;
  } catch {
    return fallback;
  }
};
const read = (key, fallback = []) => {
  const value = safeRead(key, fallback);
  return Array.isArray(value) ? value : fallback;
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
const safeText = (tag, text, className) => {
  const node = document.createElement(tag);
  node.textContent = String(text ?? "");
  if (className) node.className = className;
  return node;
};

const settings = Object.assign(
  { voiceReplies: true, saveChat: true, shareMemoryWithAI: false, syncToken: "", voiceName: "", voiceLang: "", voiceRate: 0.96, voicePitch: 0.98, personality: "" },
  safeRead(KEYS.settings, {})
);

function saveSettings() {
  return write(KEYS.settings, settings);
}

function getSelectedVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  return voices.find(voice => voice.name === settings.voiceName && voice.lang === settings.voiceLang) ||
    voices.find(voice => /^es(?:-|$)/i.test(voice.lang)) || null;
}

function speak(text, force = false) {
  if ((!settings.voiceReplies && !force) || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();

  const clean = String(text || "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/[*_`#]/g, "")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return;

  const voice = getSelectedVoice();
  const rate = Math.min(1.2, Math.max(0.8, Number(settings.voiceRate) || 0.96));
  const pitch = Math.min(1.2, Math.max(0.8, Number(settings.voicePitch) || 0.98));
  const sentences = clean.match(/[^.!?…]+[.!?…]*/g) || [clean];
  const chunks = [];
  let current = "";
  sentences.forEach(sentence => {
    const part = sentence.trim();
    if (!part) return;
    if ((current + " " + part).trim().length > 220 && current) {
      chunks.push(current.trim());
      current = part;
    } else {
      current = (current + " " + part).trim();
    }
  });
  if (current) chunks.push(current);

  let index = 0;
  const speakNext = () => {
    if (index >= chunks.length) return;
    const utterance = new SpeechSynthesisUtterance(chunks[index++]);
    utterance.lang = voice?.lang || "es-ES";
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.pitch = pitch;
    utterance.volume = 1;
    utterance.onend = speakNext;
    utterance.onerror = event => {
      if (event.error !== "canceled" && event.error !== "interrupted") $("systemState").textContent = "ERROR DE AUDIO";
    };
    window.speechSynthesis.speak(utterance);
  };
  speakNext();
}

function refreshVoiceList() {
  if (!("speechSynthesis" in window)) return;
  const select = $("voiceSelect");
  if (!select) return;
  const allVoices = window.speechSynthesis.getVoices();
  const spanish = allVoices.filter(voice => /^es(?:-|$)/i.test(voice.lang));
  const voices = spanish.length ? spanish : allVoices;
  const previous = settings.voiceName + "|" + settings.voiceLang;
  select.replaceChildren();

  const automatic = document.createElement("option");
  automatic.value = "";
  automatic.textContent = "Automática (predeterminada)";
  select.append(automatic);

  voices.forEach(voice => {
    const option = document.createElement("option");
    option.value = voice.name + "|" + voice.lang;
    option.textContent = voice.name + " (" + voice.lang + ")" + (voice.default ? " · predeterminada" : "");
    select.append(option);
  });

  select.value = previous;
  if (select.value !== previous) select.value = "";
  $("voiceSupport").textContent = voices.length
    ? (spanish.length ? voices.length + " voces disponibles en español en este dispositivo." : "No hay voces españolas detectadas; se muestran las voces instaladas.")
    : "El navegador todavía no ha cargado voces. Vuelve a abrir esta lista en unos segundos.";
}

function say(text, who = "assistant", persist = true) {
  const row = safeText("div", "", "message " + who);
  row.append(safeText("b", who === "assistant" ? "JARVIS" : "TÚ"));
  row.append(safeText("p", text));
  $("chatLog").append(row);
  $("chatLog").scrollTop = $("chatLog").scrollHeight;

  if (persist && settings.saveChat) {
    const history = read(KEYS.chat);
    history.push({ text, who, at: new Date().toISOString() });
    write(KEYS.chat, history.slice(-60));
  }
}

function restoreChat() {
  if (!settings.saveChat) return;
  read(KEYS.chat).forEach(message => say(message.text, message.who, false));
}

function setView(name) {
  document.querySelectorAll(".view").forEach(view => {
    view.classList.toggle("active", view.id === "view-" + name);
  });
  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle("active", button.dataset.view === name);
  });
  const titles = {
    home: "Centro de mando",
    nimbo: "NIMBO Content Studio",
    memory: "Memoria",
    tasks: "Mis tareas",
    research: "Investigación",
    tools: "Herramientas"
  };
  $("pageTitle").textContent = titles[name] || "JARVIS";
}

document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => setView(button.dataset.view));
});
document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => setView(button.dataset.go));
});

function formatDue(value) {
  if (!value) return "";
  let date;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const parts = value.split("-").map(Number);
    date = new Date(parts[0], parts[1] - 1, parts[2]);
  } else {
    date = new Date(value);
  }
  if (Number.isNaN(date.getTime())) return value;
  const dateText = date.toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  if (!value.includes("T")) return dateText;
  return dateText + " · " + date.toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function renderMemory() {
  const list = $("memoryList");
  list.replaceChildren();
  const notes = read(KEYS.notes).filter(item => !item.deletedAt);
  $("memoryCount").textContent = notes.length;

  if (!notes.length) {
    list.append(safeText("p", "Todavía no hay notas guardadas.", "empty"));
    return;
  }

  notes.forEach((item, index) => {
    const row = safeText("div", "", "data-item");
    row.append(safeText("span", item.text, "item-text"));
    row.append(safeText("small", new Date(item.created).toLocaleDateString("es-ES")));
    const remove = safeText("button", "Borrar", "delete-btn");
    remove.addEventListener("click", () => {
      const all = read(KEYS.notes);
      const visible = all.filter(item => !item.deletedAt);
      const target = visible[index];
      if (target) {
        target.deletedAt = new Date().toISOString();
        target.updatedAt = target.deletedAt;
      }
      write(KEYS.notes, all);
      renderMemory();
      syncNow(true);
    });
    row.append(remove);
    list.append(row);
  });
}

function renderTasks() {
  const list = $("taskList");
  const tasks = read(KEYS.tasks).filter(task => !task.deletedAt);
  list.replaceChildren();

  const pending = tasks.filter(task => !task.done);
  $("taskCount").textContent = pending.length;
  $("taskSummary").textContent = pending.length + " pendientes";
  $("homeTasks").replaceChildren();

  if (!tasks.length) {
    list.append(safeText("p", "Todavía no tienes tareas.", "empty"));
  }

  tasks.forEach((task, index) => {
    const row = safeText("div", "", "data-item" + (task.done ? " done" : ""));
    const check = document.createElement("input");
    check.type = "checkbox";
    check.checked = !!task.done;
    check.setAttribute("aria-label", "Marcar tarea como completada");
    check.addEventListener("change", () => {
      const all = read(KEYS.tasks);
      const visible = all.filter(item => !item.deletedAt);
      visible[index].done = check.checked;
      visible[index].updatedAt = new Date().toISOString();
      write(KEYS.tasks, all);
      renderTasks();
      syncNow(true);
    });
    row.append(check);

    const label = safeText("span", task.text, "item-text");
    const details = "Prioridad: " + (task.priority || "Normal") +
      (task.due ? " · Fecha: " + formatDue(task.due) : "");
    label.append(safeText("small", details));
    row.append(label);

    const remove = safeText("button", "Borrar", "delete-btn");
    remove.addEventListener("click", () => {
      const all = read(KEYS.tasks);
      const visible = all.filter(item => !item.deletedAt);
      const target = visible[index];
      if (target) {
        target.deletedAt = new Date().toISOString();
        target.updatedAt = target.deletedAt;
      }
      write(KEYS.tasks, all);
      renderTasks();
      syncNow(true);
    });
    row.append(remove);
    list.append(row);
  });

  pending.slice(0, 4).forEach(task => {
    const label = task.text + (task.due ? " · " + formatDue(task.due) : "");
    $("homeTasks").append(safeText("div", label, "compact-item"));
  });
  if (!pending.length) {
    $("homeTasks").append(safeText("p", "No tienes tareas pendientes.", "empty"));
  }
}

function renderAll() {
  renderTasks();
  renderMemory();
}

function makeId() {
  if (crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "jv-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
}

function addTask(text, priority = "Normal", due = "") {
  const tasks = read(KEYS.tasks);
  const now = new Date().toISOString();
  tasks.push({
    id: makeId(),
    text,
    priority,
    done: false,
    due,
    notified: false,
    created: now,
    updatedAt: now
  });
  write(KEYS.tasks, tasks);
  renderTasks();
  checkReminders();
  syncNow(true);
}

function addNote(text) {
  const notes = read(KEYS.notes);
  const now = new Date().toISOString();
  notes.unshift({ id: makeId(), text, created: now, updatedAt: now });
  write(KEYS.notes, notes);
  renderMemory();
  syncNow(true);
}

function ymd(date) {
  return date.getFullYear() + "-" +
    String(date.getMonth() + 1).padStart(2, "0") + "-" +
    String(date.getDate()).padStart(2, "0");
}

/* Interpreta expresiones sencillas: hoy, mañana, pasado mañana y a las 18:30. */
function extractSchedule(source, defaultReminder = false) {
  let cleaned = String(source || "").trim();
  const now = new Date();
  let date = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let hasDate = false;
  let hasTime = false;
  let timeAmbiguous = false;
  let hour = 9;
  let minute = 0;

  const relative = cleaned.match(/\b(pasado mañana|mañana|hoy)\b/i);
  if (relative) {
    hasDate = true;
    const term = relative[1].toLocaleLowerCase("es");
    if (term === "mañana") date.setDate(date.getDate() + 1);
    if (term === "pasado mañana") date.setDate(date.getDate() + 2);
    cleaned = cleaned.replace(relative[0], " ");
  } else {
    const explicit = cleaned.match(/\b(?:el\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
    if (explicit) {
      let year = explicit[3] ? Number(explicit[3]) : now.getFullYear();
      if (year < 100) year += 2000;
      const day = Number(explicit[1]);
      const month = Number(explicit[2]);
      date = new Date(year, month - 1, day);
      hasDate = date.getFullYear() === year &&
        date.getMonth() === month - 1 &&
        date.getDate() === day;
      if (hasDate && !explicit[3] && date < new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
        date.setFullYear(date.getFullYear() + 1);
      }
      cleaned = cleaned.replace(explicit[0], " ");
    }
  }

  const wordHours = { una: 1, una: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12 };
  const time = cleaned.match(/\ba\s+las\s+(\d{1,2}|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?::(\d{2}))?\s*(?:h|horas)?(?:\s+de\s+la\s+(mañana|tarde|noche))?\b/i);
  if (time) {
    const rawHour = time[1].toLocaleLowerCase("es");
    hour = wordHours[rawHour] || Number(rawHour);
    minute = Number(time[2] || 0);
    const daypart = (time[3] || "").toLocaleLowerCase("es");
    if (daypart === "tarde" && hour < 12) hour += 12;
    if (daypart === "noche" && hour < 12) hour += 12;
    if (daypart === "mañana" && hour === 12) hour = 0;
    timeAmbiguous = !daypart && hour >= 1 && hour <= 12;
    if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59) {
      hasTime = true;
      cleaned = cleaned.replace(time[0], " ");
    }
  }

  if (hasTime && !hasDate) {
    const candidate = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hour, minute);
    if (candidate.getTime() <= now.getTime()) date.setDate(date.getDate() + 1);
  }

  if (defaultReminder && hasDate && !hasTime) {
    hasTime = true;
    hour = 9;
    minute = 0;
  }

  cleaned = cleaned
    .replace(/\b(?:para|el día)\s*$/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "")
    .trim();

  let due = "";
  if (hasDate && hasTime) {
    due = ymd(date) + "T" + String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
  } else if (hasDate) {
    due = ymd(date);
  }
  return { text: cleaned, due, hasDate, hasTime, timeAmbiguous };
}

function dueDescription(value) {
  return formatDue(value).replace(" · ", " a las ");
}

function buildCalendarIntent(title, startDate) {
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return false;
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const encode = value => encodeURIComponent(String(value)).replace(/'/g, "%27");
  const intent = "intent://calendar/events#Intent" +
    ";scheme=content" +
    ";action=android.intent.action.INSERT" +
    ";type=vnd.android.cursor.item/event" +
    ";S.title=" + encode(title) +
    ";l.beginTime=" + start.getTime() +
    ";l.endTime=" + end.getTime() +
    ";end";
  window.location.href = intent;
  return true;
}

const AI_ENDPOINT = "https://mi-jarvis.lekramelpro.workers.dev";
const AI_REQUEST_TIMEOUT_MS = 33000;
const AI_REQUEST_TIMEOUT_SECONDS = Math.ceil(AI_REQUEST_TIMEOUT_MS / 1000);

function syncRecordKey(item, kind) {
  if (item.id) return String(item.id);
  const created = String(item.created || "legacy");
  const content = String(item.text || "").slice(0, 120);
  return kind + ":" + created + ":" + content;
}

function syncRecordTime(item) {
  const value = item.updatedAt || item.deletedAt || item.created || "";
  const time = Date.parse(value);
  return Number.isNaN(time) ? 0 : time;
}

function mergeSyncRecords(localItems, remoteItems, kind) {
  const merged = new Map();
  [...remoteItems, ...localItems].forEach(raw => {
    if (!raw || typeof raw.text !== "string") return;
    const item = Object.assign({}, raw, {
      id: syncRecordKey(raw, kind),
      updatedAt: raw.updatedAt || raw.deletedAt || raw.created || new Date(0).toISOString()
    });
    const previous = merged.get(item.id);
    if (!previous || syncRecordTime(item) >= syncRecordTime(previous)) {
      merged.set(item.id, item);
    }
  });
  return Array.from(merged.values());
}

function stableSyncRecords(items, kind) {
  return mergeSyncRecords([], items, kind)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/*
 * Guarda notas y tareas como una sola operación lógica.
 * Si falla cualquiera de las escrituras, intenta restaurar ambos valores
 * anteriores y evita enviar al servidor un estado local incompleto.
 */
function writeSyncSnapshot(notes, tasks) {
  const entries = [
    [KEYS.notes, notes],
    [KEYS.tasks, tasks]
  ];
  const previous = [];

  try {
    for (const [key] of entries) previous.push([key, localStorage.getItem(key)]);
  } catch {
    return false;
  }

  try {
    for (const [key, value] of entries) {
      localStorage.setItem(key, JSON.stringify(value));
    }
    return true;
  } catch {
    for (const [key, rawValue] of previous) {
      try {
        if (rawValue === null) localStorage.removeItem(key);
        else localStorage.setItem(key, rawValue);
      } catch {
        // La restauración es de mejor esfuerzo; nunca ocultar el fallo original.
      }
    }
    return false;
  }
}

let syncInProgress = false;
let syncPending = false;
let syncPendingForcePush = false;

async function syncRequest(action, data) {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(AI_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + settings.syncToken
      },
      body: JSON.stringify({ action, data }),
      signal: controller.signal
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(result.error || "No se pudo sincronizar.");
      error.status = response.status;
      throw error;
    }
    return result;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("La sincronización ha superado 15 segundos. Comprueba la conexión y vuelve a intentarlo.");
    }
    const networkFailure = error instanceof TypeError ||
      /failed to fetch|networkerror|fetch failed/i.test(String(error?.message || ""));
    if (networkFailure) {
      throw new Error("No se ha podido conectar con la memoria sincronizada. Comprueba Internet y vuelve a intentarlo.");
    }
    throw error;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function syncNow(silent = false, forcePush = true, conflictRetry = false) {
  if (!settings.syncToken) {
    if ($("syncStatus")) $("syncStatus").textContent = "Primero crea y guarda una clave de sincronización.";
    if (!silent) say("Primero introduce y guarda tu clave de sincronización.");
    return false;
  }
  if (syncInProgress) {
    syncPending = true;
    syncPendingForcePush = syncPendingForcePush || forcePush;
    return false;
  }
  syncInProgress = true;
  const button = $("syncNow");
  const status = $("syncStatus");
  if (button) button.disabled = true;
  if (status) status.textContent = "Sincronizando memoria…";

  try {
    const remote = await syncRequest("sync_pull");
    const remoteNotes = Array.isArray(remote.data?.notes) ? remote.data.notes : [];
    const remoteTasks = Array.isArray(remote.data?.tasks) ? remote.data.tasks : [];
    const notes = mergeSyncRecords(read(KEYS.notes), remoteNotes, "note");
    const tasks = mergeSyncRecords(read(KEYS.tasks), remoteTasks, "task");
    const changedRemotely =
      JSON.stringify(stableSyncRecords(notes, "note")) !== JSON.stringify(stableSyncRecords(remoteNotes, "note")) ||
      JSON.stringify(stableSyncRecords(tasks, "task")) !== JSON.stringify(stableSyncRecords(remoteTasks, "task"));

    if (!writeSyncSnapshot(notes, tasks)) {
      throw new Error("No se han podido guardar las notas y tareas en este dispositivo. No se enviaron cambios al servidor; comprueba el espacio disponible y vuelve a intentarlo.");
    }
    renderAll();

    if (forcePush || changedRemotely) {
      await syncRequest("sync_push", {
        notes,
        tasks,
        expectedUpdatedAt: remote.updatedAt ?? null
      });
    }
    if (status) status.textContent = "Sincronizado · " + new Date().toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
    if (!silent) say("Memoria y tareas sincronizadas con tus otros dispositivos.");
    return true;
  } catch (error) {
    if (error?.status === 409 && !conflictRetry) {
      if (status) status.textContent = "Cambios simultáneos detectados. Combinando de nuevo…";
      window.setTimeout(() => syncNow(true, false, true), 0);
      return false;
    }
    if (status) status.textContent = "No se ha podido sincronizar: " + error.message;
    if (!silent) say("Error de sincronización: " + error.message);
    return false;
  } finally {
    syncInProgress = false;
    if (button) button.disabled = false;
    if (syncPending) {
      const pushPendingChanges = syncPendingForcePush;
      syncPending = false;
      syncPendingForcePush = false;
      window.setTimeout(() => syncNow(true, pushPendingChanges), 0);
    }
  }
}


async function askJarvis(text) {
  const saved = read(KEYS.chat).slice(-6);
  const history = saved.map((message, index) => ({
    role: message.who === "assistant" ? "model" : "user",
    text: String(message.text || "").slice(index === saved.length - 1 && message.who !== "assistant" ? 0 : -1400)
  }));

  if (
    !history.length ||
    history[history.length - 1].role !== "user" ||
    history[history.length - 1].text !== text
  ) {
    history.push({ role: "user", text });
  }

  const memory = [];
  if (settings.shareMemoryWithAI) {
    const notes = read(KEYS.notes)
      .filter(note => !note.deletedAt)
      .slice(0, 10)
      .map(note => "Nota guardada: " + String(note.text || "").slice(0, 220));
    const tasks = read(KEYS.tasks)
      .filter(task => !task.deletedAt)
      .slice(0, 10)
      .map(task => (task.done ? "Tarea completada: " : "Tarea pendiente: ") +
        String(task.text || "").slice(0, 160) +
        (task.due ? " · Fecha: " + formatDue(task.due) : ""));
    memory.push(...notes, ...tasks);
    memory.push("Fecha y hora local del usuario: " + new Date().toLocaleString("es-ES"));
  }

  const requestBody = JSON.stringify({
    messages: history,
    memory,
    personality: String(settings.personality || "").slice(0, 20000)
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(AI_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody,
        signal: controller.signal
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const providerErrors = [
          ["Cloudflare", data.cloudflareError],
          ["Gemini", data.geminiError]
        ].filter(([, value]) => typeof value === "string" && value.trim());

        const diagnostics = providerErrors.length
          ? "\n\nDiagnóstico técnico:\n" + providerErrors
              .map(([provider, value]) => provider + ": " + value.trim().slice(0, 240))
              .join("\n")
          : "";

        const detail = typeof data.detail === "string" ? " (" + data.detail + ")" : "";
        return (data.error || "No se pudo obtener respuesta.") + detail + diagnostics;
      }
      if (typeof data.reply !== "string" || !data.reply.trim()) return "La IA no ha devuelto una respuesta. Inténtalo otra vez.";
      return data.reply.trim();
    } catch (error) {
      if (error?.name === "AbortError") {
        return `JARVIS ha superado el tiempo máximo de espera de ${AI_REQUEST_TIMEOUT_SECONDS} segundos. No hace falta que resumas el mensaje: prueba de nuevo cuando el servicio esté estable.`;
      }
      const networkFailure = error instanceof TypeError || /failed to fetch|networkerror|fetch failed/i.test(String(error?.message || ""));
      if (networkFailure && attempt === 0) {
        $("systemState").textContent = "RECUPERANDO CONEXIÓN…";
        await new Promise(resolve => window.setTimeout(resolve, 700));
        continue;
      }
      if (networkFailure) return navigator.onLine === false
        ? "No hay conexión a Internet. Comprueba el Wi-Fi o los datos móviles y vuelve a intentarlo."
        : "No he podido conectar con el servidor de JARVIS (fallo de red o de acceso). He intentado reconectar automáticamente. Comprueba la conexión y vuelve a intentarlo.";
      return "Error al consultar la IA: " + String(error?.message || "error desconocido").slice(0, 240);
    } finally {
      window.clearTimeout(timeoutId);
    }
  }
  return "No he podido conectar con JARVIS. Inténtalo de nuevo.";
}

function describePendingTasks() {
  const pending = read(KEYS.tasks).filter(task => !task.done && !task.deletedAt);
  if (!pending.length) return "No tienes tareas pendientes.";
  return "Tienes " + pending.length + " tareas pendientes: " +
    pending.map(task => task.text + (task.due ? " (" + dueDescription(task.due) + ")" : "")).join("; ");
}

function describeMemory() {
  const notes = read(KEYS.notes).filter(note => !note.deletedAt);
  if (!notes.length) return "Todavía no tienes notas guardadas.";
  return "Tienes " + notes.length + " notas guardadas. " +
    notes.slice(0, 5).map((note, index) => (index + 1) + ". " + note.text).join(" ");
}

let commandQueue = Promise.resolve();

function processCommand(raw) {
  const text = String(raw || "").trim();
  if (!text) return commandQueue;
  commandQueue = commandQueue.then(() => processCommandInternal(text)).catch(error => {
    $("systemState").textContent = "ERROR";
    const message = "Ha ocurrido un error al procesar la orden: " + (error?.message || "error desconocido") + ".";
    say(message);
    speak(message);
  });
  return commandQueue;
}

async function processCommandInternal(raw) {
  const text = String(raw || "").trim();
  if (!text) return;
  say(text, "user");
  $("systemState").textContent = "PROCESANDO";

  const commandText = text.replace(/^[\s.,;:¡¿]*(?:(?:oye|hey|hola)\s+)?jarvis[\s,.:;¡¿-]*/i, "").trim() || text;
  const low = commandText.toLocaleLowerCase("es");
  let reply = "";
  let useAI = false;
  let match;

  match = commandText.match(/^(?:(?:por favor)\s*)?(?:agéndame|agendame|agenda|programa|añade|anade|agrega|crea|pon|ponme|mete|meteme|anota)\s+(?:(?:una?|el|la)\s+)?(?:(?:cita|reunión|reunion|evento)\s+)?(?:(?:en|al)\s+(?:mi\s+)?calendario\s+)?(.+)/i);
  if (match) {
    const calendarDetails = match[1].replace(/\b(?:en|al)\s+(?:mi\s+)?calendario\b/ig, " ").trim();
    const schedule = extractSchedule(calendarDetails, false);
    const hasClearTime = schedule.hasTime;
    if (!schedule.hasDate && /\b(?:el\s+)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/.test(calendarDetails)) {
      reply = "La fecha indicada no existe. Comprueba el día y el mes antes de crear el evento.";
    } else if (!schedule.hasDate || !hasClearTime || schedule.timeAmbiguous) {
      reply = "Puedo preparar el evento en el calendario de tu Samsung. Dime el día y la hora exactos. Si dices «a las seis», aclara si es de la mañana o de la tarde; por ejemplo: «agenda una cita mañana a las seis de la tarde».";
    } else {
      const title = (schedule.text || "Cita").replace(/^(?:una\s+)?(?:cita|reunión|reunion|evento)\s*/i, "").trim() || "Cita";
      if (buildCalendarIntent(title, schedule.due)) {
        reply = "He preparado «" + title + "» para " + dueDescription(schedule.due) + ". Android abrirá la aplicación de calendario disponible. Revisa los datos y pulsa Guardar; el evento no se añade hasta que lo confirmes allí.";
      } else {
        reply = "No he podido preparar el evento. Comprueba la fecha y la hora.";
      }
    }
  } else if ((match = commandText.match(/^(?:recuérdame|recuerdame|avísame|avisame)\s+(.+)/i))) {
    const schedule = extractSchedule(match[1], true);
    const taskText = schedule.text || "Recordatorio";
    if (!schedule.hasDate && /\b(?:el\s+)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/.test(match[1])) {
      reply = "La fecha indicada no existe. Comprueba el día y el mes; no he creado el recordatorio.";
    } else if (!schedule.due) {
      addTask(taskText);
      reply = "He guardado «" + taskText + "» como tarea. Para programar el aviso, dime el día y la hora, por ejemplo: «recuérdame estudiar mañana a las 18:00».";
    } else {
      addTask(taskText, "Normal", schedule.due);
      reply = "He programado el recordatorio de «" + taskText + "» para " +
        dueDescription(schedule.due) + ". Para recibir el aviso, activa las notificaciones y mantén JARVIS abierto.";
    }
  } else if ((match = commandText.match(/^(?:añade|agrega|crea|apunta)\s+(?:una\s+)?tarea\s+(?:de\s+)?(.+)/i))) {
    const schedule = extractSchedule(match[1], false);
    const taskText = schedule.text || "Nueva tarea";
    if (!schedule.hasDate && /\b(?:el\s+)?\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/.test(match[1])) {
      reply = "La fecha indicada no existe. Comprueba el día y el mes; no he creado la tarea.";
    } else {
      addTask(taskText, "Normal", schedule.due);
      reply = "He añadido la tarea: " + taskText +
        (schedule.due ? " · Fecha: " + dueDescription(schedule.due) : "") + ".";
    }
  } else if ((match = commandText.match(/^(?:guarda|anota|recuerda)\s+(?:que\s+)?(.+)/i))) {
    addNote(match[1]);
    reply = "He guardado en memoria: " + match[1] + ".";
  } else if (/^(?:busca|investiga|buscar)\s+(.+)/i.test(commandText)) {
    const query = commandText.replace(/^(?:busca|investiga|buscar)\s+/i, "");
    window.open("https://www.google.com/search?q=" + encodeURIComponent(query), "_blank", "noopener,noreferrer");
    reply = "He abierto una búsqueda sobre: " + query + ".";
  } else if (/^(?:abre|inicia)\s+(calendar|calendario|drive|gmail|correo)/i.test(commandText)) {
    const app = commandText.match(/(calendar|calendario|drive|gmail|correo)/i)[0].toLowerCase();
    const urls = {
      calendar: "https://calendar.google.com/",
      calendario: "https://calendar.google.com/",
      drive: "https://drive.google.com/",
      gmail: "https://mail.google.com/",
      correo: "https://mail.google.com/"
    };
    window.open(urls[app], "_blank", "noopener,noreferrer");
    reply = "Abriendo " + app + ".";
  } else if (/qué tareas|mis tareas|pendientes/.test(low)) {
    reply = describePendingTasks();
  } else if (/qué recuerdas|mis notas|qué sabes de mí|memoria/.test(low)) {
    reply = describeMemory();
  } else if (/qué hora|dime la hora/.test(low)) {
    reply = "Son las " + new Date().toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit"
    }) + ".";
  } else if (/qué fecha|qué día es|fecha de hoy/.test(low)) {
    reply = "Hoy es " + new Date().toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    }) + ".";
  } else if (/ayuda|qué puedes hacer|comandos/.test(low)) {
    reply = "Puedo conversar contigo, guardar notas, gestionar tareas y recordatorios, consultar pendientes y preparar eventos para tu calendario Android. En el móvil, revisa el evento y pulsa Guardar para confirmarlo. También puedo responder por voz si está activado.";
  } else {
    useAI = true;
  }

  if (useAI) {
    $("systemState").textContent = "CONSULTANDO IA";
    reply = await askJarvis(text);
  }
  $("systemState").textContent = "RESPUESTA LISTA";
  say(reply);
  speak(reply);
  window.setTimeout(() => {
    if ($("systemState").textContent === "RESPUESTA LISTA") updateNetworkStatus();
  }, 1800);
}

$("memoryForm").addEventListener("submit", event => {
  event.preventDefault();
  const text = $("memoryInput").value.trim();
  if (!text) return;
  addNote(text);
  $("memoryInput").value = "";
  say("He guardado esa nota en la memoria de este dispositivo.");
});

$("taskForm").addEventListener("submit", event => {
  event.preventDefault();
  const text = $("taskInput").value.trim();
  if (!text) return;
  addTask(text, $("taskPriority").value, $("taskDate").value || "");
  $("taskInput").value = "";
  $("taskDate").value = "";
  const notificationsAvailable = "Notification" in window && Notification.permission === "granted";
  say("Tarea añadida. " + (notificationsAvailable
    ? "Comprobaré el recordatorio mientras JARVIS esté abierto."
    : "Activa las notificaciones en Herramientas para recibir avisos."));
});

function download(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$("exportMemory").addEventListener("click", () => {
  download("jarvis-memoria.json", read(KEYS.notes));
});
$("exportAll").addEventListener("click", () => {
  const safeSettings = {
    voiceReplies: !!settings.voiceReplies,
    saveChat: !!settings.saveChat,
    shareMemoryWithAI: !!settings.shareMemoryWithAI,
    voiceName: String(settings.voiceName || ""),
    voiceLang: String(settings.voiceLang || ""),
    voiceRate: Number(settings.voiceRate) || 0.96,
    voicePitch: Number(settings.voicePitch) || 0.98,
    personality: String(settings.personality || "").slice(0, 20000)
  };
  download("jarvis-copia-seguridad.json", {
    version: 8,
    businessTests: read(businessTestsKey),
    nimboHooks: read("jarvis-nimbo-hooks-v1"),
    nimboMetrics: read("jarvis-nimbo-metrics-v1"),
    notes: read(KEYS.notes),
    tasks: read(KEYS.tasks),
    chat: read(KEYS.chat),
    settings: safeSettings,
    dailySkillProgress: skillProgress,
    futsalProgress,
    futsalReviews,
    weeklyReviews,
    exportedAt: new Date().toISOString()
  });
});

$("importFile").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("La copia supera el tamaño máximo de 5 MB");
    }
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.notes) || !Array.isArray(data.tasks)) {
      throw new Error("Formato no válido");
    }
    if (data.notes.length > 5000 || data.tasks.length > 5000 ||
        (Array.isArray(data.chat) && data.chat.length > 5000) ||
        (Array.isArray(data.businessTests) && data.businessTests.length > 100) ||\n        (Array.isArray(data.nimboHooks) && data.nimboHooks.length > 300) ||\n        (Array.isArray(data.nimboMetrics) && data.nimboMetrics.length > 500)) {
      throw new Error("La copia supera el tamaño admitido");
    }
    const validProgress = value => value === undefined ||
      (value && typeof value === "object" && !Array.isArray(value) &&
       Object.keys(value).length <= 1000 &&
       Object.entries(value).every(([date,name]) =>
         /^\d{4}-\d{2}-\d{2}$/.test(date) &&
         typeof name === "string" && name.length <= 120));
    if (!validProgress(data.dailySkillProgress) || !validProgress(data.futsalProgress)) {
      throw new Error("El progreso guardado no tiene un formato válido");
    }
    const validFutsalReviews = value => value === undefined ||
      (Array.isArray(value) && value.length <= 30 &&
       value.every(item => item && typeof item === "object" &&
         typeof item.date === "string" && typeof item.type === "string" &&
         typeof item.good === "string" && typeof item.improve === "string" &&
         typeof item.next === "string" &&
         item.good.length <= 500 && item.improve.length <= 500 && item.next.length <= 180));
    const validWeeklyReviews = value => value === undefined ||
      (Array.isArray(value) && value.length <= 12 &&
       value.every(item => item && typeof item === "object" &&
         typeof item.date === "string" && typeof item.summary === "string" &&
         item.summary.length <= 3000));
    const validBusinessTests = value => value === undefined ||
      (Array.isArray(value) && value.length <= 100 &&
       value.every(item => item && typeof item === "object" &&
        typeof item.date === "string" && typeof item.name === "string" &&
        typeof item.hypothesis === "string" && typeof item.result === "string" &&
        typeof item.next === "string" && item.name.length <= 140 &&
        item.hypothesis.length <= 400 && item.result.length <= 500 && item.next.length <= 180));
    const validNimboHooks = value => value === undefined ||
      (Array.isArray(value) && value.length <= 300 && value.every(item =>
        item && typeof item.id === "string" && typeof item.text === "string" &&
        item.text.length <= 500 && typeof item.angle === "string" &&
        typeof item.format === "string" && typeof item.variant === "string" &&
        typeof item.created === "string"));
    const validNimboMetrics = value => value === undefined ||
      (Array.isArray(value) && value.length <= 500 && value.every(item =>
        item && typeof item.id === "string" && typeof item.hookId === "string" &&
        typeof item.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
        ["views","likes","comments","shares","saves","profile","clicks"].every(key =>
          Number.isFinite(item[key]) && item[key] >= 0) &&
        (item.retention === null || (Number.isFinite(item.retention) && item.retention >= 0 && item.retention <= 100))));
    if (!validNimboHooks(data.nimboHooks) || !validNimboMetrics(data.nimboMetrics)) {
      throw new Error("Los datos de NIMBO no tienen un formato válido");
    }
    if (!validFutsalReviews(data.futsalReviews) || !validWeeklyReviews(data.weeklyReviews) ||
        !validBusinessTests(data.businessTests)) {
      throw new Error("El historial de progreso no tiene un formato válido");
    }
    if (!confirm("La importación sustituirá tus notas, tareas y conversación, y recuperará las preferencias y los historiales de progreso incluidos en la copia. La clave privada de sincronización no se incluye ni se modifica. ¿Continuar?")) return;
    if (!write(KEYS.notes, data.notes) || !write(KEYS.tasks, data.tasks)) {
      throw new Error("No hay espacio suficiente para guardar los datos");
    }
    if (Array.isArray(data.chat) && !write(KEYS.chat, data.chat)) {
      throw new Error("No hay espacio suficiente para guardar la conversación");
    }
    if (data.settings && typeof data.settings === "object" && !Array.isArray(data.settings)) {
      const imported = data.settings;
      if (typeof imported.voiceReplies === "boolean") settings.voiceReplies = imported.voiceReplies;
      if (typeof imported.saveChat === "boolean") settings.saveChat = imported.saveChat;
      if (typeof imported.shareMemoryWithAI === "boolean") settings.shareMemoryWithAI = imported.shareMemoryWithAI;
      if (typeof imported.voiceName === "string") settings.voiceName = imported.voiceName.slice(0, 200);
      if (typeof imported.voiceLang === "string") settings.voiceLang = imported.voiceLang.slice(0, 30);
      if (Number.isFinite(Number(imported.voiceRate))) settings.voiceRate = Math.min(1.25, Math.max(0.75, Number(imported.voiceRate)));
      if (Number.isFinite(Number(imported.voicePitch))) settings.voicePitch = Math.min(1.3, Math.max(0.7, Number(imported.voicePitch)));
      if (typeof imported.personality === "string") settings.personality = imported.personality.slice(0, 20000);
      if (!saveSettings()) throw new Error("No se pudieron guardar las preferencias");
      $("voiceReplies").checked = settings.voiceReplies;
      $("saveChat").checked = settings.saveChat;
      $("shareMemoryWithAI").checked = settings.shareMemoryWithAI;
      $("voiceRate").value = String(settings.voiceRate);
      $("voicePitch").value = String(settings.voicePitch);
      $("voiceRateValue").textContent = settings.voiceRate.toFixed(2) + "×";
      $("voicePitchValue").textContent = settings.voicePitch.toFixed(2);
      $("personalityInput").value = settings.personality;
      refreshVoiceList();
    }
    const replaceProgress = (key, target, imported) => {
      if (imported === undefined) return;
      if (!write(key, imported)) throw new Error("No se pudo guardar el historial de progreso");
      Object.keys(target).forEach(date => delete target[date]);
      Object.assign(target, imported);
    };
    replaceProgress(skillProgressKey, skillProgress, data.dailySkillProgress);
    replaceProgress(futsalProgressKey, futsalProgress, data.futsalProgress);
    if (data.futsalReviews !== undefined) {
      if (!write(futsalReviewKey, data.futsalReviews)) throw new Error("No se pudo guardar el historial de futsal");
      futsalReviews = data.futsalReviews;
      renderFutsalReviews();
    }
    if (data.weeklyReviews !== undefined) {
      if (!write(weeklyReviewKey, data.weeklyReviews)) throw new Error("No se pudo guardar el historial semanal");
      weeklyReviews = data.weeklyReviews;
      renderWeeklyReviews();
    }
    if (data.businessTests !== undefined) {
      if (!write(businessTestsKey, data.businessTests)) throw new Error("No se pudo guardar el historial de negocio");
      businessTests = data.businessTests;
      renderBusinessTests();
    }
    if (data.nimboHooks !== undefined) {
      if (!write("jarvis-nimbo-hooks-v1", data.nimboHooks)) throw new Error("No se pudo guardar la biblioteca de hooks");
      nimboHooks = data.nimboHooks; renderNimboHooks();
    }
    if (data.nimboMetrics !== undefined) {
      if (!write("jarvis-nimbo-metrics-v1", data.nimboMetrics)) throw new Error("No se pudieron guardar las métricas de NIMBO");
      nimboMetrics = data.nimboMetrics; renderNimboMetrics();
    }
    renderDailySkillStatus();
    renderFutsalStatus();
    $("chatLog").replaceChildren();
    restoreChat();
    renderAll();
    say("Copia de seguridad importada correctamente, incluidas tus preferencias y el progreso guardado. La clave de sincronización se ha conservado.");
  } catch {
    alert("No se pudo importar el archivo. Comprueba que sea una copia de JARVIS válida.");
  } finally {
    event.target.value = "";
  }
});

$("searchForm").addEventListener("submit", event => {
  event.preventDefault();
  const query = $("searchInput").value.trim();
  if (query) {
    window.open("https://www.google.com/search?q=" + encodeURIComponent(query), "_blank", "noopener,noreferrer");
  }
});

async function showReminder(task) {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const title = "JARVIS · Recordatorio";
  const options = { body: task.text, tag: "jarvis-task-" + task.created };
  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(title, options);
    } else {
      new Notification(title, options);
    }
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch {
      return false;
    }
  }
}

let remindersCheckInProgress = false;

async function checkReminders() {
  if (remindersCheckInProgress ||
      !("Notification" in window) ||
      Notification.permission !== "granted") return;

  remindersCheckInProgress = true;
  try {
    const tasks = read(KEYS.tasks);
    let changed = false;
    const now = Date.now();

    for (const task of tasks) {
      if (task.done || task.notified || !task.due || !task.due.includes("T")) continue;
      const timestamp = new Date(task.due).getTime();
      if (Number.isNaN(timestamp) || timestamp > now) continue;

      // Evita avisos antiguos, pero no marca como enviado un aviso reciente
      // hasta que el navegador confirme que pudo mostrarlo.
      if (timestamp < now - 24 * 60 * 60 * 1000) {
        task.notified = true;
        changed = true;
        continue;
      }

      if (await showReminder(task)) {
        task.notified = true;
        changed = true;
      }
    }

    if (changed) write(KEYS.tasks, tasks);
  } finally {
    remindersCheckInProgress = false;
  }
}

$("searchInput").setAttribute("aria-label", "Buscar en internet");
$("chatForm").addEventListener("submit", event => {
  event.preventDefault();
  const value = $("chatInput").value;
  $("chatInput").value = "";
  processCommand(value);
});
$("focusInputBtn").addEventListener("click", () => $("chatInput").focus());

const coachPrompts = {
  dropshipping: "Quiero trabajar en NIMBO, mi proyecto de contenido orgánico y tienda online de una almohada infantil de viaje. Las variantes son Husky, Cerdito y Conejito; el producto tiene forma H, no U. Ayúdame con contenido, organización de clips, hooks, guiones y análisis de métricas reales. Aplica PCD (Promesa, Curiosidad, Disruptividad) al hook y PAS (Problema, Agitación, Solución) al vídeo. Consulta primero las estructuras disponibles del archivo 1000 Hooks Virales; no digas que has usado BONUS 2 – 50 Hooks Para Viralizar Siempre porque no está disponible en esta biblioteca. Restricciones: hasta tener documentación del proveedor, no mostrar a menores usando NIMBO dentro del coche ni instalado en una silla infantil; no afirmar seguridad, homologación, compatibilidad con sillas/cinturones, protección del cuello ni prevención de caída de cabeza. No inventes reseñas, plazos, precio, descuentos ni condiciones comerciales. Mantén el producto idéntico a la referencia y separa datos, hipótesis y propuestas. Prioriza tareas pequeñas, orgánicas y sin gasto; cualquier pago, cuenta o compromiso debe revisarse con un adulto responsable.",
  deporte: "Actúa como mi entrenador educativo de fútbol sala, especializado en porteros. Ayúdame a mejorar colocación, ángulos, posición de base, blocaje, desvíos seguros, desplazamientos, juego con los pies, pase, comunicación con la defensa, lectura de juego y toma de decisiones. Primero pregúntame por el próximo entrenamiento o partido, carga de la semana, cansancio y molestias. Adapta todo a mi edad: prioriza técnica de calidad y sesiones breves, sin impactos ni ejercicios de riesgo sin entrenador. En días con entrenamiento o partido no añadas carga física; ofrece análisis táctico, visualización o recuperación. No inventes estadísticas ni prometas convocatorias. Dame un objetivo, un ejercicio supervisable y una forma de evaluar la ejecución.",
  alterego: "Activa mi modo de disciplina: dame una misión breve para hoy que entrene constancia, autocontrol, calma y comunicación segura. Que sea concreta, medible y compatible con mis estudios, descanso y deporte. No quiero frases vacías: quiero una acción que pueda completar.",
  revision: "Haz conmigo una revisión semanal breve y honesta de todas mis áreas: dropshipping, estudios, futsal y rendimiento deportivo, disciplina, habilidades personales, inglés/lectura, descanso y equilibrio. Pregunta por hechos y resultados observados, distingue datos de suposiciones y ayúdame a elegir un máximo de tres prioridades para la semana. Respeta mi horario escolar, entrenamientos, partidos, familia y sueño; no llenes todos los huecos.",
  estudios: "Actúa como tutor de estudio. Pregúntame qué asignatura, tema y fecha de examen o entrega tengo. Ayúdame a entenderlo con explicaciones claras, ejemplos, preguntas activas y ejercicios graduados; no me des solo la respuesta. Detecta qué parte no entiendo, prepara una sesión breve y termina con una comprobación para ver si lo he aprendido. Adapta el plan a mi horario y descanso.",
  plan: "Ayúdame a organizar los próximos siete días de forma realista. Primero pregunta por compromisos fijos, exámenes/entregas, entrenamientos/partidos, tareas del negocio y energía disponible. Después ordena lo importante, limita las prioridades, deja márgenes y descanso. No inventes huecos de agenda ni programes más carga deportiva en días de entrenamiento o partido. Devuélveme un plan sencillo y una primera acción de 10 minutos."
};

const dailySkills = [
  {name:"Comunicación clara",desc:"Expresar lo que piensas con orden, calma y precisión.",practice:"Explica una idea en 30 segundos: primero la conclusión y después dos razones.",prompt:"Entréname en comunicación clara. Enséñame una técnica, ponme un ejercicio práctico de 5 minutos y hazme practicar aquí. Dame feedback específico sobre claridad, estructura y respeto, sin hacer el ejercicio por mí."},
  {name:"Escucha activa",desc:"Comprender antes de responder y hacer preguntas que aporten.",practice:"En una conversación, resume con tus palabras lo que la otra persona quiso decir antes de dar tu opinión.",prompt:"Entréname en escucha activa con una simulación breve. Enséñame a escuchar, resumir y preguntar sin interrumpir. Haz de interlocutor y evalúa mis respuestas."},
  {name:"Hablar con seguridad",desc:"Transmitir confianza sin imponerte ni fingir saberlo todo.",practice:"Expón una opinión con esta estructura: «Pienso que… porque…; aunque también veo…». ",prompt:"Entréname para hablar con seguridad. Haz una práctica guiada de exposición breve, corrige muletillas o falta de claridad y enséñame a reconocer con naturalidad lo que no sé."},
  {name:"Negociación",desc:"Buscar acuerdos justos entendiendo intereses y alternativas.",practice:"Piensa en una situación cotidiana y escribe qué necesitas tú y qué podría necesitar la otra persona.",prompt:"Enséñame negociación ética desde cero con un caso cotidiano. Practiquemos preguntas, intereses, propuestas y acuerdos justos; nada de manipulación ni presión."},
  {name:"Pensamiento crítico",desc:"Separar hechos, opiniones, suposiciones y pruebas.",practice:"Elige una afirmación que hayas visto hoy y apunta qué evidencia la apoyaría o la debilitaría.",prompt:"Entréname en pensamiento crítico con una afirmación o caso. Ayúdame a distinguir hechos, opiniones, hipótesis y evidencias, y hazme justificar mi conclusión."},
  {name:"Autocontrol",desc:"Elegir la respuesta adecuada en vez de reaccionar por impulso.",practice:"Antes de responder a algo que te moleste, haz una pausa y formula una respuesta calmada.",prompt:"Entréname en autocontrol con una situación cotidiana. Practiquemos una pausa, identificar opciones y elegir una respuesta firme y respetuosa."},
  {name:"Disciplina y constancia",desc:"Cumplir compromisos pequeños incluso cuando baja la motivación.",practice:"Elige una tarea importante y trabaja en ella durante 10 minutos sin cambiar de actividad.",prompt:"Ayúdame a entrenar disciplina sostenible. Diseña una misión de 10 minutos, anticipa una distracción probable y enséñame a volver a la tarea sin culpabilizarme."},
  {name:"Pensamiento estratégico",desc:"Priorizar lo importante y anticipar consecuencias.",practice:"Antes de empezar una tarea, escribe el resultado que buscas y el siguiente paso más útil.",prompt:"Entréname en pensamiento estratégico con un problema realista. Hazme definir objetivo, restricciones, opciones, riesgos y primer paso."},
  {name:"Liderazgo",desc:"Dar ejemplo, asumir responsabilidad y ayudar al equipo a avanzar.",practice:"Ofrece ayuda concreta a alguien de tu equipo o clase y escucha qué necesita.",prompt:"Enséñame liderazgo responsable. Practiquemos cómo organizar un pequeño equipo, repartir tareas, escuchar y asumir errores sin mandar ni intimidar."},
  {name:"Gestión del tiempo",desc:"Proteger prioridades y dejar espacio para descansar.",practice:"Elige las tres prioridades reales de hoy y decide cuál es la primera.",prompt:"Entréname en gestión del tiempo. Ayúdame a priorizar estudios, descanso, deporte y proyectos sin llenar cada minuto ni sacrificar sueño."},
  {name:"Resolver problemas",desc:"Dividir un reto grande en partes que puedas abordar.",practice:"Describe un problema y divídelo en tres partes pequeñas que sí puedas controlar.",prompt:"Entréname en resolución de problemas. Guíame con preguntas para definir el problema, encontrar causas, generar opciones y probar un primer paso."},
  {name:"Asertividad",desc:"Decir lo que necesitas con respeto y límites claros.",practice:"Practica esta frase: «Entiendo tu punto, pero yo prefiero… porque…».",prompt:"Entréname en asertividad con un roleplay cotidiano. Practiquemos decir no, expresar desacuerdo y poner límites con respeto, sin agresividad."},
  {name:"Aprender más rápido",desc:"Recordar y aplicar lo aprendido, no solo releerlo.",practice:"Recuerda sin mirar tres ideas de algo que hayas estudiado y comprueba después qué faltó.",prompt:"Enséñame técnicas de aprendizaje activo. Hazme una mini prueba de recuerdo, corrige mis lagunas y ayúdame a aplicar lo aprendido."},
  {name:"Toma de decisiones",desc:"Decidir con información suficiente y aceptar que no hay certeza total.",practice:"Para una decisión pequeña, compara dos opciones con una ventaja y un coste de cada una.",prompt:"Entréname en toma de decisiones. Guíame para comparar opciones, criterios, consecuencias e incertidumbre sin buscar una certeza imposible."}
];
const dailySkillDate = new Date().toLocaleDateString("en-CA");
const dayNumber = Math.floor(new Date(dailySkillDate + "T12:00:00").getTime() / 86400000);
const dailySkillIndex = ((dayNumber % dailySkills.length) + dailySkills.length) % dailySkills.length;
const todaySkill = dailySkills[dailySkillIndex];
const skillProgressKey = "jarvis-daily-skill-progress-v1";
const skillProgress = safeRead(skillProgressKey, {});
$("dailySkillNumber").textContent = String(dailySkillIndex + 1).padStart(2,"0") + " / " + String(dailySkills.length).padStart(2,"0");
$("dailySkillName").textContent = todaySkill.name;
$("dailySkillDescription").textContent = todaySkill.desc;
$("dailySkillPractice").textContent = todaySkill.practice;
function renderDailySkillStatus() {
  const completed = skillProgress[dailySkillDate] === todaySkill.name;
  $("dailySkillStatus").textContent = completed
    ? "Práctica de hoy marcada. Mañana tendrás una habilidad nueva."
    : "No hace falta hacerlo perfecto: cuenta intentarlo y aprender.";
  $("completeDailySkill").textContent = completed ? "Práctica completada ✓" : "He practicado hoy";
  $("completeDailySkill").disabled = completed;
}
$("trainDailySkill").addEventListener("click", () => processCommand(
  "Quiero hacer mi entrenamiento diario de habilidades. La habilidad de hoy es " + todaySkill.name +
  ". Objetivo: " + todaySkill.desc + " Reto: " + todaySkill.practice + " " + todaySkill.prompt +
  " Adapta la práctica a mi edad, hazme participar y termina con una valoración concreta y una pequeña forma de aplicar esta habilidad hoy."
));
$("completeDailySkill").addEventListener("click", () => {
  skillProgress[dailySkillDate] = todaySkill.name;
  if (!write(skillProgressKey, skillProgress)) {
    $("dailySkillStatus").textContent = "No se ha podido guardar el progreso en este dispositivo.";
    return;
  }
  renderDailySkillStatus();
});
renderDailySkillStatus();


const futsalSkills = [
  {name:"Colocación y ángulos",desc:"Ajustar tu posición según balón, portería, rival y posibles pases.",practice:"Con tu entrenador o compañero, desde posiciones estáticas, señala dónde te colocarías ante balón centrado y balón en banda. Explica por qué; no hace falta lanzarse.",prompt:"Entréname en colocación y reducción de ángulos para portero de fútbol sala con una situación táctica y preguntas para que yo decida."},
  {name:"Posición de base y desplazamientos",desc:"Mantener equilibrio y llegar preparado sin cruzar los pies innecesariamente.",practice:"Sin balón y a ritmo suave, practica pequeños ajustes laterales y vuelve a una posición equilibrada. Para si notas molestias.",prompt:"Entréname en posición de base y desplazamientos de portero de futsal. Dame claves técnicas y una práctica suave, sin saltos ni impactos."},
  {name:"Blocaje y seguridad",desc:"Elegir cuándo asegurar el balón y cuándo despejarlo a una zona segura.",practice:"Repasa con un entrenador la forma correcta de colocar manos y cuerpo para blocar. Hoy puedes analizar una parada que hayas visto.",prompt:"Enséñame criterios de blocaje y seguridad para portero de futsal. Hazme decidir ante varias trayectorias y explícame los errores comunes sin ejercicios peligrosos."},
  {name:"Juego con los pies",desc:"Controlar, perfilarte y elegir un pase sencillo bajo presión.",practice:"Con balón y espacio libre, realiza pases suaves a un objetivo cercano con ambos pies, si estás descansado y tu entrenador lo ve adecuado.",prompt:"Entréname en juego con los pies como portero de fútbol sala: perfil corporal, primer control, pase y decisión. Haz una simulación de partido."},
  {name:"Lectura de juego",desc:"Anticipar pase, tiro, segundo palo y movimientos del rival.",practice:"Mira una jugada de futsal y pausa antes del tiro: predice las opciones del atacante y explica qué información has usado.",prompt:"Entréname en lectura de juego para portero de futsal. Preséntame situaciones y pídeme anticipar tiro, pase o segundo palo."},
  {name:"Uno contra uno y decisiones",desc:"Esperar, mantener equilibrio y elegir el momento adecuado con ayuda del entrenador.",practice:"Analiza una situación de uno contra uno en vídeo o con tu entrenador; explica qué señales del atacante observarías.",prompt:"Entréname en toma de decisiones en uno contra uno como portero de futsal mediante escenarios tácticos, sin simular contactos ni ejercicios arriesgados."},
  {name:"Comunicación y liderazgo",desc:"Dar indicaciones breves, claras y útiles a la defensa.",practice:"Practica tres llamadas cortas y concretas para organizar una defensa: quién marca, dónde está el apoyo y cuándo salir.",prompt:"Entréname en comunicación de portero: llamadas claras, anticipación y liderazgo respetuoso. Haz una simulación de partido y dame feedback."}
];
const futsalDate = new Date().toLocaleDateString("en-CA");
const futsalDay = Math.floor(new Date(futsalDate + "T12:00:00").getTime() / 86400000);
const futsalIndex = ((futsalDay % futsalSkills.length) + futsalSkills.length) % futsalSkills.length;
const todayFutsal = futsalSkills[futsalIndex];
const futsalProgressKey = "jarvis-futsal-progress-v1";
const futsalProgress = safeRead(futsalProgressKey, {});
$("futsalNumber").textContent = String(futsalIndex + 1).padStart(2,"0") + " / " + String(futsalSkills.length).padStart(2,"0");
$("futsalFocus").textContent = todayFutsal.name;
$("futsalDescription").textContent = todayFutsal.desc;
$("futsalPractice").textContent = todayFutsal.practice;
function renderFutsalStatus() {
  const completed = futsalProgress[futsalDate] === todayFutsal.name;
  $("futsalStatus").textContent = completed
    ? "Práctica de hoy registrada. La prioridad es la calidad, no acumular carga."
    : "Si tienes entrenamiento, partido, molestias o cansancio, no añadas carga física: usa la práctica mental o descansa.";
  $("completeFutsal").textContent = completed ? "Práctica completada ✓" : "He practicado hoy";
  $("completeFutsal").disabled = completed;
}
$("trainFutsal").addEventListener("click", () => processCommand(
  "Quiero entrenar como portero de fútbol sala. Mi foco de hoy es " + todayFutsal.name +
  ". Objetivo: " + todayFutsal.desc + " Práctica sugerida: " + todayFutsal.practice +
  " " + todayFutsal.prompt +
  " Antes de proponer carga física, pregúntame si hoy tengo entrenamiento o partido, cómo estoy de cansancio y si tengo molestias. Si hoy ya entreno o juego, cambia a una tarea táctica o de recuperación. Adapta todo a mi edad y no propongas ejercicios de riesgo sin supervisión."
));
$("completeFutsal").addEventListener("click", () => {
  futsalProgress[futsalDate] = todayFutsal.name;
  if (!write(futsalProgressKey, futsalProgress)) {
    $("futsalStatus").textContent = "No se ha podido guardar el progreso en este dispositivo.";
    return;
  }
  renderFutsalStatus();
});
renderFutsalStatus();


const futsalReviewKey = "jarvis-futsal-reviews-v1";
let futsalReviews = safeRead(futsalReviewKey, []);
if (!Array.isArray(futsalReviews)) futsalReviews = [];
function renderFutsalReviews() {
  const list = $("futsalReviewList");
  list.replaceChildren();
  $("futsalReviewCount").textContent = futsalReviews.length + " guardadas";
  if (!futsalReviews.length) {
    list.append(safeText("p", "Aún no has guardado ninguna revisión.", "muted"));
    return;
  }
  futsalReviews.slice(0,3).forEach(review => {
    const card = safeText("article", "", "futsal-review-entry");
    const heading = safeText("strong", review.type + " · " + new Date(review.date).toLocaleDateString("es-ES"));
    const good = safeText("p", "Bien: " + review.good);
    const improve = safeText("p", "A mejorar: " + review.improve);
    const next = safeText("p", "Siguiente objetivo: " + review.next);
    const analyse = safeText("button", "Analizar con JARVIS", "btn secondary");
    analyse.type = "button";
    analyse.addEventListener("click", () => processCommand(
      "Ayúdame a aprender de esta revisión de fútbol sala como portero. Tipo: " + review.type +
      ". Qué hice bien: " + review.good + ". Qué quiero mejorar: " + review.improve +
      ". Mi siguiente objetivo: " + review.next +
      ". Dame feedback equilibrado, identifica una posible causa sin darla por segura y propón una sola tarea técnica o táctica breve, segura y adecuada a mi edad. Pregunta por contexto si hace falta."
    ));
    card.append(heading,good,improve,next,analyse);
    list.append(card);
  });
}
$("futsalReviewForm").addEventListener("submit", event => {
  event.preventDefault();
  const review = {
    id: "futsal-" + Date.now(),
    date: new Date().toISOString(),
    type: $("futsalReviewType").value,
    good: $("futsalReviewGood").value.trim(),
    improve: $("futsalReviewImprove").value.trim(),
    next: $("futsalReviewNext").value.trim()
  };
  if (!review.good || !review.improve || !review.next) return;
  futsalReviews.unshift(review);
  futsalReviews = futsalReviews.slice(0,30);
  if (!write(futsalReviewKey, futsalReviews)) {
    futsalReviews.shift();
    say("No he podido guardar la revisión en este dispositivo.");
    return;
  }
  $("futsalReviewGood").value = "";
  $("futsalReviewImprove").value = "";
  $("futsalReviewNext").value = "";
  renderFutsalReviews();
  say("Revisión guardada. Cuando quieras, podemos analizarla juntos.");
});
renderFutsalReviews();

const weeklyReviewKey = "jarvis-weekly-reviews-v1";
let weeklyReviews = safeRead(weeklyReviewKey, []);
if (!Array.isArray(weeklyReviews)) weeklyReviews = [];
function renderWeeklyReviews() {
  const list = $("weeklyReviewList");
  list.replaceChildren();
  $("weeklyReviewCount").textContent = weeklyReviews.length + " guardadas";
  if (!weeklyReviews.length) {
    list.append(safeText("p", "Todavía no hay revisiones semanales.", "muted"));
    return;
  }
  weeklyReviews.slice(0,3).forEach(review => {
    const card = safeText("article", "", "futsal-review-entry");
    const heading = safeText("strong", "Semana del " + new Date(review.date).toLocaleDateString("es-ES"));
    const summary = safeText("p", review.summary);
    const analyse = safeText("button", "Volver a analizar", "btn secondary");
    analyse.type = "button";
    analyse.addEventListener("click", () => processCommand(
      "Analiza esta revisión integral de mi semana y ayúdame a preparar los próximos siete días. " +
      review.summary +
      " Separa hechos de suposiciones, reconoce avances reales, detecta el principal obstáculo y propone como máximo tres prioridades y una primera acción pequeña. Respeta estudios, edad, entrenamientos, descanso y vida personal. No inventes resultados ni me sobrecargues."
    ));
    card.append(heading,summary,analyse);
    list.append(card);
  });
}
$("weeklyReviewForm").addEventListener("submit", event => {
  event.preventDefault();
  const fields = [
    ["Negocio y dropshipping", $("weeklyBusiness").value],
    ["Estudios", $("weeklyStudies").value],
    ["Deporte y futsal", $("weeklySport").value],
    ["Disciplina y desarrollo personal", $("weeklyHabits").value],
    ["Energía, descanso y equilibrio", $("weeklyWellbeing").value]
  ].map(([label,value]) => ({label,value:value.trim()})).filter(item => item.value);
  if (!fields.length) {
    say("Escribe al menos una línea sobre tu semana para poder analizarla.");
    return;
  }
  const review = {
    id: "weekly-" + Date.now(),
    date: new Date().toISOString(),
    summary: fields.map(item => item.label + ": " + item.value).join("\n")
  };
  weeklyReviews.unshift(review);
  weeklyReviews = weeklyReviews.slice(0,12);
  if (!write(weeklyReviewKey, weeklyReviews)) {
    weeklyReviews.shift();
    say("No he podido guardar la revisión en este dispositivo.");
    return;
  }
  renderWeeklyReviews();
  processCommand(
    "Haz mi revisión integral de esta semana y prepara un plan realista para los próximos siete días. Mis datos: " +
    review.summary +
    " Distingue hechos de suposiciones, identifica avances, elige como máximo tres prioridades generales y concreta una acción inicial de 10 minutos. Si falta información, pregúntame antes de asumir. Respeta mi horario escolar, futsal, descanso, edad y compromisos. No añadas entrenamientos físicos extra en días de partido o entrenamiento."
  );
});
renderWeeklyReviews();

const businessTestsKey = "jarvis-business-tests-v1";
let businessTests = safeRead(businessTestsKey, []);
if (!Array.isArray(businessTests)) businessTests = [];
function renderBusinessTests() {
  const list = $("businessTestList");
  list.replaceChildren();
  $("businessTestCount").textContent = businessTests.length + " guardados";
  if (!businessTests.length) { list.append(safeText("p", "Aún no has registrado experimentos.", "muted")); return; }
  businessTests.slice(0,4).forEach(test => {
    const card = safeText("article", "", "futsal-review-entry");
    card.append(safeText("strong", test.name + " · " + new Date(test.date).toLocaleDateString("es-ES")),
      safeText("p", "Hipótesis: " + test.hypothesis), safeText("p", "Resultado: " + test.result),
      safeText("p", "Siguiente paso: " + test.next));
    const analyse = safeText("button", "Analizar con JARVIS", "btn secondary");
    analyse.type = "button";
    analyse.addEventListener("click", () => processCommand(
      "Analiza este experimento de dropshipping. Prueba: " + test.name + ". Hipótesis: " + test.hypothesis +
      ". Resultado observado: " + test.result + ". Siguiente paso: " + test.next +
      ". Separa datos de hipótesis, no inventes métricas ni afirmes causalidad con una sola prueba. Sugiere una mejora orgánica pequeña y de bajo coste. Cualquier pago o compromiso comercial debe revisarse con mis padres o tutor."
    ));
    card.append(analyse); list.append(card);
  });
}
$("businessTestForm").addEventListener("submit", event => {
  event.preventDefault();
  const test = {id:"business-"+Date.now(),date:new Date().toISOString(),name:$("businessTestName").value.trim(),
    hypothesis:$("businessTestHypothesis").value.trim(),result:$("businessTestResult").value.trim(),next:$("businessTestNext").value.trim()};
  if (!test.name || !test.hypothesis || !test.result || !test.next) return;
  businessTests.unshift(test); businessTests=businessTests.slice(0,100);
  if (!write(businessTestsKey,businessTests)) {businessTests.shift();say("No he podido guardar el experimento. Comprueba el espacio disponible.");return;}
  $("businessTestForm").reset();renderBusinessTests();say("Experimento guardado. Ya puedes compararlo con tus siguientes pruebas.");
});
renderBusinessTests();

document.querySelectorAll("[data-coach]").forEach(button => {
  button.addEventListener("click", () => {
    const prompt = coachPrompts[button.dataset.coach];
    if (!prompt) return;
    processCommand(prompt);
  });
});

let activeRecognition = null;
$("voiceBtn").addEventListener("click", () => {
  if (activeRecognition) {
    try { activeRecognition.stop(); } catch {}
    $("voiceBtn").textContent = "Cerrando micrófono…";
    return;
  }
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    say("El reconocimiento de voz no está disponible en este navegador. Puedes escribir en el chat.");
    return;
  }

  const recognition = new Recognition();
  activeRecognition = recognition;
  recognition.lang = "es-ES";
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  let finalTranscript = "";
  let submitted = false;

  recognition.onstart = () => {
    $("systemState").textContent = "ESCUCHANDO";
    $("voiceBtn").textContent = "■ Detener escucha";
    $("voiceBtn").disabled = false;
  };

  recognition.onresult = event => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const part = event.results[i][0].transcript || "";
      if (event.results[i].isFinal) finalTranscript += part + " ";
      else interim += part;
    }
    const heard = (finalTranscript + " " + interim).trim();
    if (heard) {
      $("systemState").textContent = (finalTranscript.trim() ? "TE ESCUCHO: " + heard : "TE ESCUCHO: " + interim.trim()).slice(0, 58);
    }
  };

  recognition.onerror = event => {
    const messages = {
      "not-allowed": "El navegador ha bloqueado el micrófono. Revisa los permisos de esta página y permite el acceso al micrófono.",
      "service-not-allowed": "El servicio de reconocimiento de voz no está permitido en este navegador. Prueba con Chrome actualizado.",
      "audio-capture": "No se ha podido acceder al micrófono. Comprueba que funciona y que ninguna otra aplicación lo está utilizando.",
      "network": "El reconocimiento de voz ha fallado por un problema de conexión o del servicio. Comprueba Internet e inténtalo de nuevo.",
      "no-speech": "No he detectado voz. Pulsa el micrófono y vuelve a hablar.",
      "aborted": "El reconocimiento de voz se ha detenido."
    };
    const message = messages[event.error] ||
      "Ha ocurrido un error de reconocimiento de voz (" + String(event.error || "desconocido") + "). Inténtalo de nuevo.";
    $("systemState").textContent = event.error === "aborted" ? "ASISTENTE CONECTADO" : "ERROR DE VOZ";
    if (event.error !== "aborted") say(message);
  };

  recognition.onend = () => {
    if (activeRecognition === recognition) activeRecognition = null;
    $("voiceBtn").disabled = false;
    $("voiceBtn").textContent = "🎙 Hablar con JARVIS";
    const completeTranscript = finalTranscript.trim();
    if (completeTranscript && !submitted) {
      submitted = true;
      $("systemState").textContent = "TRANSCRIPCIÓN LISTA";
      processCommand(completeTranscript);
    } else if ($("systemState").textContent === "ESCUCHANDO" ||
               $("systemState").textContent.startsWith("TE ESCUCHO:")) {
      $("systemState").textContent = "ASISTENTE CONECTADO";
    }
  };

  try {
    recognition.start();
  } catch {
    if (activeRecognition === recognition) activeRecognition = null;
    $("voiceBtn").disabled = false;
    $("voiceBtn").textContent = "🎙 Hablar con JARVIS";
    $("systemState").textContent = "ASISTENTE CONECTADO";
    say("El micrófono ya está activo o el navegador no permite iniciarlo.");
  }
});

$("voiceReplies").checked = settings.voiceReplies;
$("saveChat").checked = settings.saveChat;
$("shareMemoryWithAI").checked = settings.shareMemoryWithAI;
$("syncTokenInput").value = settings.syncToken || "";
$("voiceRate").value = String(settings.voiceRate || 1);
$("voicePitch").value = String(settings.voicePitch || 1);
$("voiceRateValue").textContent = Number($("voiceRate").value).toFixed(2) + "×";
$("voicePitchValue").textContent = Number($("voicePitch").value).toFixed(2);
refreshVoiceList();
if ("speechSynthesis" in window) {
  window.speechSynthesis.addEventListener("voiceschanged", refreshVoiceList);
}
$("voiceSelect").addEventListener("change", event => {
  const value = event.target.value;
  if (!value) {
    settings.voiceName = "";
    settings.voiceLang = "";
  } else {
    const parts = value.split("|");
    settings.voiceName = parts[0] || "";
    settings.voiceLang = parts[1] || "";
  }
  saveSettings();
});
function saveVoiceTuning() {
  settings.voiceRate = Number($("voiceRate").value);
  settings.voicePitch = Number($("voicePitch").value);
  $("voiceRateValue").textContent = settings.voiceRate.toFixed(2) + "×";
  $("voicePitchValue").textContent = settings.voicePitch.toFixed(2);
  saveSettings();
}
$("voiceRate").addEventListener("input", saveVoiceTuning);

$("voicePitch").addEventListener("input", saveVoiceTuning);

const personalityInput = $("personalityInput");
if (personalityInput) personalityInput.value = String(settings.personality || "");
$("savePersonality").addEventListener("click", () => {
  settings.personality = String(personalityInput.value || "").trim().slice(0, 20000);
  personalityInput.value = settings.personality;
  if (!saveSettings()) {
    $("personalityStatus").textContent = "No se ha podido guardar. Comprueba el espacio disponible del navegador.";
    say("No he podido guardar los cambios en este dispositivo.");
    return;
  }
  $("personalityStatus").textContent = settings.personality
    ? "Comportamiento guardado. JARVIS lo aplicará en las próximas respuestas de IA."
    : "No hay instrucciones personalizadas. JARVIS utilizará su comportamiento predeterminado.";
  say("He guardado tus instrucciones de comportamiento.");
});
$("resetPersonality").addEventListener("click", () => {
  personalityInput.value = "";
  settings.personality = "";
  if (!saveSettings()) {
    $("personalityStatus").textContent = "No se han podido guardar los cambios. Comprueba el espacio del navegador.";
    return;
  }
  $("personalityStatus").textContent = "Instrucciones borradas. Se utilizará el comportamiento predeterminado.";
  say("He borrado las instrucciones personalizadas.");
});
$("testVoice").addEventListener("click", () => {
  if (!("speechSynthesis" in window)) {
    say("Este navegador no permite cambiar la voz.");
    return;
  }
  speak("Hola. Soy JARVIS. Esta es una prueba de la voz que has seleccionado.", true);
});
$("generateSyncToken").addEventListener("click", () => {
  if (!window.crypto || typeof window.crypto.getRandomValues !== "function") {
    say("Este navegador no permite generar una clave segura.");
    return;
  }
  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  const token = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  $("syncTokenInput").value = token;
  $("syncStatus").textContent = "Clave generada. Cópiala a Cloudflare como secreto JARVIS_SYNC_TOKEN y después guárdala aquí.";
});
$("copySyncToken").addEventListener("click", async () => {
  const token = $("syncTokenInput").value.trim();
  if (!token) {
    say("Primero genera una clave de sincronización.");
    return;
  }
  try {
    await navigator.clipboard.writeText(token);
    say("Clave copiada. Pégala en Cloudflare como secreto JARVIS_SYNC_TOKEN. No la compartas por el chat.");
  } catch {
    say("No he podido copiarla automáticamente. Selecciona el contenido del campo y cópialo manualmente.");
  }
});
$("saveSyncToken").addEventListener("click", async () => {
  const token = $("syncTokenInput").value.trim();
  if (token.length < 32) {
    say("La clave de sincronización debe tener al menos 32 caracteres. Utiliza una clave aleatoria y no la compartas en el chat.");
    return;
  }
  settings.syncToken = token;
  saveSettings();
  await syncNow(false);
});
$("syncNow").addEventListener("click", () => syncNow(false));

$("voiceReplies").addEventListener("change", event => {
  settings.voiceReplies = event.target.checked;
  saveSettings();
  if (!settings.voiceReplies && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
});
$("saveChat").addEventListener("change", event => {
  settings.saveChat = event.target.checked;
  if (!settings.saveChat) {
    localStorage.removeItem(KEYS.chat);
    $("chatLog").replaceChildren();
    say("La conversación ya no se guardará en este dispositivo.", "assistant", false);
  }
  saveSettings();
});
$("shareMemoryWithAI").addEventListener("change", event => {
  settings.shareMemoryWithAI = event.target.checked;
  saveSettings();
  say(settings.shareMemoryWithAI
    ? "De acuerdo. Enviaré tus notas guardadas a la IA como contexto para ayudarte a recordar. No incluyas contraseñas ni datos sensibles."
    : "He desactivado el uso de tus notas como contexto de la IA. Seguirán guardadas en este dispositivo.");
});

$("clearChat").addEventListener("click", () => {
  if (!confirm("¿Borrar el historial de conversación de este dispositivo?")) return;
  localStorage.removeItem(KEYS.chat);
  $("chatLog").replaceChildren();
  say("Conversación borrada.", "assistant", false);
});

$("enableNotifications").addEventListener("click", async () => {
  if (!("Notification" in window)) {
    say("Este navegador no admite notificaciones.");
    return;
  }
  const permission = await Notification.requestPermission();
  if (permission === "granted") {
    say("Notificaciones activadas. Los avisos de tareas se mostrarán mientras JARVIS esté abierto.");
    checkReminders();
  } else {
    say("No se han concedido permisos de notificación.");
  }
});

function updateClock() {
  $("clock").textContent = new Date().toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit"
  });
}
updateClock();
setInterval(updateClock, 30000);

restoreChat();
renderAll();

let installPrompt = null;
const installButton = $("installBtn");
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  window.navigator.standalone === true;

if (isInstalled()) {
  installButton.hidden = true;
} else {
  // Keep a visible fallback: some Android browsers do not emit beforeinstallprompt.
  installButton.hidden = false;
}

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (isInstalled()) {
    installButton.hidden = true;
    return;
  }

  if (!installPrompt) {
    say("Para crear el acceso directo en Android: abre JARVIS en Chrome, toca el menú ⋮ y elige «Instalar aplicación» o «Añadir a pantalla de inicio». En Samsung Internet, abre el menú y busca «Añadir página a» → «Pantalla Inicio». Si la opción no aparece, comprueba que estás usando la web oficial y que está cargada por HTTPS.");
    return;
  }

  installButton.disabled = true;
  try {
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice?.outcome === "accepted") {
      say("Solicitud de instalación aceptada. Android añadirá JARVIS a tus aplicaciones.");
    } else {
      say("No se ha instalado JARVIS. Puedes volver a intentarlo cuando quieras.");
    }
  } catch {
    say("No se ha podido abrir la instalación automática. Usa el menú ⋮ del navegador y elige «Instalar aplicación» o «Añadir a pantalla de inicio».");
  } finally {
    installPrompt = null;
    installButton.disabled = false;
    installButton.hidden = isInstalled();
  }
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
  say("JARVIS se ha instalado correctamente en este dispositivo.");
});

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

// El estado de red del navegador no confirma la disponibilidad de los proveedores IA.
function updateNetworkStatus() {
  const state = $("systemState");
  if (!state) return;
  const online = navigator.onLine;
  state.textContent = online
    ? "RED DISPONIBLE · IA AÚN NO VERIFICADA"
    : "SIN RED · MODO LOCAL";
  state.closest(".system-state")?.classList.toggle("offline", !online);
}
window.addEventListener("online", updateNetworkStatus);
window.addEventListener("offline", updateNetworkStatus);
updateNetworkStatus();

checkReminders();
setInterval(checkReminders, 15000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) checkReminders();
});
window.addEventListener("focus", () => {
  checkReminders();
  if (settings.syncToken) syncNow(true, false);
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && settings.syncToken) syncNow(true, false);
});
window.setInterval(() => {
  if (!document.hidden && settings.syncToken) syncNow(true, false);
}, 60000);
if (settings.syncToken) {
  window.setTimeout(() => syncNow(true), 1200);
}


// NIMBO Content Studio — registros locales y conexión con el chat de JARVIS.
const NIMBO_HOOKS_KEY = "jarvis-nimbo-hooks-v1";
const NIMBO_METRICS_KEY = "jarvis-nimbo-metrics-v1";
let nimboHooks = read(NIMBO_HOOKS_KEY, []);
let nimboMetrics = read(NIMBO_METRICS_KEY, []);

const nimboPrompts = {
  hooks: `Trabaja como estratega de contenido orgánico para NIMBO. Genera 8 hooks distintos para Reels/TikTok. Consulta primero las estructuras disponibles de "1000 Hooks Virales" que se incluyen aquí como referencia: (1) "Así es como se ve [cosa] cuando..." (2) "¿Y si te dijera que este [ítem]..." (3) "Aquí está lo que debes buscar al comprar [producto]" (4) "¿Realmente importa qué tipo de [producto]...?" (5) "Todos te dicen [idea], pero nadie te explica [detalle]". No copies literalmente: adapta y cita la estructura base por nombre/idea. El archivo "BONUS 2 – 50 Hooks Para Viralizar Siempre" no está disponible en este espacio, así que no afirmes usarlo. Para cada hook, puntúa Promesa, Curiosidad y Disruptividad (PCD) de 0 a 2 y explica en una línea. Después añade una estructura PAS (Problema, Agitación, Solución) que el vídeo pueda demostrar realmente. Contexto: NIMBO vende una almohada infantil de viaje con variantes Husky, Cerdito y Conejito. Producto de forma H. La ficha y la documentación de uso/compatibilidad aún no están confirmadas. No mostrar a un menor usando NIMBO dentro de un coche. No afirmar seguridad, homologación, compatibilidad con sillas/cinturones, protección del cuello, prevención de caída de cabeza ni resultados no demostrados. No inventar reseñas, testimonios, urgencia, plazos, descuentos, precio ni condiciones de devolución. Prioriza hooks de identificación, elección entre personajes, detalles visibles y preguntas comerciales verificables. No propongas hooks que dependan de demostrar su uso dentro del coche.`,
  scripts: `Prepara 3 guiones de vídeo vertical para NIMBO, de 10–15 segundos, usando solo clips y planos que describa el usuario. Estructura: 0–2 s hook visual y textual; 2–7 s desarrollo; 7–11 s presentación visual del producto; cierre comercial solo con datos confirmados. Cada guion debe incluir texto en pantalla, voz opcional, plano exacto, corte/ritmo, descripción y CTA. Aplica PCD al hook y PAS al relato. Respeta estrictamente: no mostrar menores usando el producto dentro del coche; no representar el producto instalado en una silla infantil ni junto a un cinturón/arnés; no afirmar seguridad, homologación, compatibilidad, protección del cuello, prevención de caída de cabeza o comodidad garantizada. El producto tiene forma H, no U. Mantén su diseño idéntico a la referencia.`,
  clips: `Ayuda a organizar los clips de NIMBO. Pide o utiliza una lista con nombre de archivo, duración, qué aparece, variante, encuadre, calidad y restricciones. Clasifica cada clip por función (hook visual, desarrollo, producto, detalle, transición, cierre), recomienda combinaciones concretas y explica qué clips no deben mezclarse. No inventes contenido de clips que no hayas visto. No propongas planos de menores usando el producto en el coche ni demostraciones en sillas infantiles. El producto es de forma H y debe conservar su aspecto exacto.`,
  review: `Analiza los resultados de contenido de NIMBO con los datos reales que se faciliten. Compara hooks, formatos, variantes y horas solo si hay datos suficientes. Calcula tasas con sus denominadores, separa hechos de hipótesis y no declares ganador por una sola publicación. Señala muestras pequeñas, diferencias de plataforma y variables que impiden una comparación justa. Propón un siguiente experimento que cambie una variable cada vez. Nunca inventes métricas ni atribuyas ventas a un vídeo sin evidencia.`
};

function nimboEscape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[char]));
}
function nimboDownloadCsv(filename, rows) {
  if (!rows.length) { say("Todavía no hay datos para exportar."); return; }
  const csv = rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(";")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], {type:"text/csv;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click();
  URL.revokeObjectURL(url);
}
function renderNimboHooks() {
  const list = $("nimboHookList");
  const select = $("nimboMetricHook");
  if (!list || !select) return;
  list.replaceChildren(); select.replaceChildren();
  $("nimboHookCount").textContent = nimboHooks.length + " guardados";
  if (!nimboHooks.length) list.append(safeText("p","Todavía no hay hooks guardados.","empty"));
  nimboHooks.forEach(hook => {
    const row = safeText("div","","data-item");
    row.append(safeText("span",hook.text,"item-text"));
    row.append(safeText("small",hook.angle + " · " + hook.format + " · " + hook.variant + " · " + new Date(hook.created).toLocaleDateString("es-ES")));
    const remove = safeText("button","Borrar","delete-btn");
    remove.type = "button";
    remove.addEventListener("click", () => {
      nimboHooks = nimboHooks.filter(item => item.id !== hook.id);
      write(NIMBO_HOOKS_KEY,nimboHooks); renderNimboHooks(); renderNimboMetrics();
    });
    row.append(remove); list.append(row);
  });
  const placeholder = document.createElement("option"); placeholder.value = ""; placeholder.textContent = nimboHooks.length ? "Selecciona un hook" : "Guarda primero un hook"; select.append(placeholder);
  nimboHooks.forEach(hook => {
    const option = document.createElement("option"); option.value = hook.id;
    option.textContent = hook.text.slice(0,90); select.append(option);
  });
}
function renderNimboMetrics() {
  const list = $("nimboMetricList");
  if (!list) return;
  list.replaceChildren(); $("nimboMetricCount").textContent = nimboMetrics.length + " registros";
  if (!nimboMetrics.length) { list.append(safeText("p","Aún no hay métricas registradas.","empty")); return; }
  nimboMetrics.slice().sort((a,b) => b.date.localeCompare(a.date)).forEach(metric => {
    const hook = nimboHooks.find(item => item.id === metric.hookId);
    const interactions = metric.likes + metric.comments + metric.shares + metric.saves;
    const rate = metric.views > 0 ? (interactions / metric.views * 100).toFixed(2) + "%" : "—";
    const row = safeText("div","","data-item");
    row.append(safeText("span",(hook?.text || "Hook eliminado") + " · " + metric.date,"item-text"));
    row.append(safeText("small",metric.views.toLocaleString("es-ES") + " visualizaciones · interacción " + rate + " · " + metric.profile + " visitas al perfil · " + metric.clicks + " clics" + (metric.retention === null ? "" : " · retención " + metric.retention + "%")));
    const remove = safeText("button","Borrar","delete-btn"); remove.type = "button";
    remove.addEventListener("click", () => { nimboMetrics = nimboMetrics.filter(item => item.id !== metric.id); write(NIMBO_METRICS_KEY,nimboMetrics); renderNimboMetrics(); });
    row.append(remove); list.append(row);
  });
}
$("nimboHookForm")?.addEventListener("submit", event => {
  event.preventDefault();
  const hook = {id:"nimbo-hook-"+Date.now(),created:new Date().toISOString(),text:$("nimboHookText").value.trim(),angle:$("nimboHookAngle").value,format:$("nimboHookFormat").value,variant:$("nimboHookVariant").value};
  if (!hook.text) return;
  nimboHooks.unshift(hook); nimboHooks = nimboHooks.slice(0,300);
  if (!write(NIMBO_HOOKS_KEY,nimboHooks)) { nimboHooks.shift(); say("No se pudo guardar el hook. Comprueba el espacio disponible."); return; }
  $("nimboHookForm").reset(); renderNimboHooks(); say("Hook guardado en la biblioteca de NIMBO.");
});
$("nimboMetricForm")?.addEventListener("submit", event => {
  event.preventDefault();
  const number = id => Math.max(0,Number($(id).value)||0);
  const views = number("nimboMetricViews");
  const metric = {id:"nimbo-metric-"+Date.now(),hookId:$("nimboMetricHook").value,date:$("nimboMetricDate").value,views,likes:number("nimboMetricLikes"),comments:number("nimboMetricComments"),shares:number("nimboMetricShares"),saves:number("nimboMetricSaves"),profile:number("nimboMetricProfile"),clicks:number("nimboMetricClicks"),retention:$("nimboMetricRetention").value===""?null:Number($("nimboMetricRetention").value)};
  if (!metric.hookId || !metric.date || !Number.isFinite(views)) return;
  nimboMetrics.unshift(metric); nimboMetrics = nimboMetrics.slice(0,500);
  if (!write(NIMBO_METRICS_KEY,nimboMetrics)) { nimboMetrics.shift(); say("No se pudieron guardar las métricas. Comprueba el espacio disponible."); return; }
  $("nimboMetricForm").reset(); $("nimboMetricDate").value = new Date().toISOString().slice(0,10); renderNimboMetrics(); say("Métricas guardadas. Se han registrado sin alterar los datos originales.");
});
$("nimboExportHooks")?.addEventListener("click", () => nimboDownloadCsv("nimbo-hooks.csv",[["hook","angle","format","variant","created"],...nimboHooks.map(h=>[h.text,h.angle,h.format,h.variant,h.created])]));
$("nimboExportMetrics")?.addEventListener("click", () => nimboDownloadCsv("nimbo-metrics.csv",[["date","hook","views","likes","comments","shares","saves","profile_visits","link_clicks","avg_retention_percent"],...nimboMetrics.map(m=>[m.date,nimboHooks.find(h=>h.id===m.hookId)?.text||"Hook eliminado",m.views,m.likes,m.comments,m.shares,m.saves,m.profile,m.clicks,m.retention])]));
document.querySelectorAll("[data-nimbo-action]").forEach(button => button.addEventListener("click", () => {
  const action = button.dataset.nimboAction;
  let prompt = nimboPrompts[action];
  if (!prompt) return;
  if (action === "review") {
    const summary = nimboMetrics.map(m => {
      const hook = nimboHooks.find(h => h.id === m.hookId);
      return {date:m.date,hook:hook?.text||"eliminado",views:m.views,likes:m.likes,comments:m.comments,shares:m.shares,saves:m.saves,profile_visits:m.profile,clicks:m.clicks,retention:m.retention};
    });
    prompt += "\n\nDatos registrados en la app (JSON):\n" + JSON.stringify(summary);
  }
  processCommand(prompt);
}));
$("nimboMetricDate") && ($("nimboMetricDate").value = new Date().toISOString().slice(0,10));
renderNimboHooks(); renderNimboMetrics();
