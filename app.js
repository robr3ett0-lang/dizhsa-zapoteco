const words = [
  { zap: "teiby", pron: "te’ihby", es: "uno", deck: "numeros" },
  { zap: "tyop", pron: "tyo’p", es: "dos", deck: "numeros" },
  { zap: "chon", pron: "chòonn", es: "tres", deck: "numeros" },
  { zap: "tap", pron: "tahp", es: "cuatro", deck: "numeros" },
  { zap: "gai", pron: "gài’", es: "cinco", deck: "numeros" },
  { zap: "xop", pron: "x:òp", es: "seis", deck: "numeros" },
  { zap: "gaz", pron: "gàaz", es: "siete", deck: "numeros" },
  { zap: "xon", pron: "x:òon", es: "ocho", deck: "numeros" },
  { zap: "ga", pron: "gààa’", es: "nueve", deck: "numeros" },
  { zap: "tsë", pron: "tsêë’", es: "diez", deck: "numeros" },

  { zap: "caj", pron: "ca’j", es: "caja", deck: "mercado" },
  { zap: "dadich", pron: "dahdi’ihch", es: "cobija", deck: "mercado" },
  { zap: "gues", pron: "guehs", es: "olla de barro", deck: "mercado" },
  { zap: "gyia", pron: "gyììa’", es: "flor", deck: "mercado" },
  { zap: "gyizhily", pron: "gyizhi’iilly", es: "silla", deck: "mercado" },
  { zap: "lat", pron: "la’t", es: "lata", deck: "mercado" },
  { zap: "mes", pron: "me’es", es: "mesa", deck: "mercado" },
  { zap: "plad", pron: "plaàad", es: "plato", deck: "mercado" },
  { zap: "zhimy", pron: "zhìi’mmy", es: "canasta, cesto", deck: "mercado" },
  { zap: "juguet", pron: "jugue’t", es: "juguete", deck: "mercado" },

  { zap: "naa", pron: "nàa’", es: "yo; me", deck: "frases" },
  { zap: "liu", pron: "lìu’", es: "tú; te (informal)", deck: "frases" },
  { zap: "ajy", pron: "a’jy", es: "sí", deck: "frases" },
  { zap: "tegwag", pron: "tèe’gwahg", es: "no", deck: "frases" },
  { zap: "yo", pron: "yòòo’", es: "está bien", deck: "frases" },
  { zap: "Bac", pron: "Ba’ahc", es: "Tlacolula", deck: "frases" },
  { zap: "San Luc", pron: "Sann Lu’uc", es: "San Lucas Quiaviní", deck: "frases" },
  { zap: "cali", pron: "cali", es: "dónde", deck: "frases" },
  { zap: "bgaly", pron: "bgaaly", es: "cuánto (dinero)", deck: "frases" },
  { zap: "ricy", pron: "ri’cy", es: "ahí", deck: "frases" }
];

const $ = (id) => document.getElementById(id);
const deckNames = { numeros: "Números", mercado: "Mercado y casa", frases: "Personas y frases" };
let filtered = words;
let cardIndex = 0;
let showingBack = false;
let quizWord = null;
let quizAnswered = false;
let quizQueue = [];
let quizTimer = null;
let recorder = null;
let recordedChunks = [];

const known = new Set(JSON.parse(localStorage.getItem("dizhsa-known") || "[]"));
let quizScore = Number(localStorage.getItem("dizhsa-quiz-score") || 0);


function audioSlug(word) {
  return word.zap.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-");
}
function openAudioDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("dizhsa-audio", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("recordings");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function saveRecording(word, blob) {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("recordings", "readwrite");
    tx.objectStore("recordings").put(blob, audioSlug(word));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
async function loadRecording(word) {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const request = db.transaction("recordings").objectStore("recordings").get(audioSlug(word));
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error);
  });
}
async function playPronunciation(word) {
  try {
    const blob = await loadRecording(word);
    const source = blob ? URL.createObjectURL(blob) : `audio/${audioSlug(word)}.mp3`;
    const audio = new Audio(source);
    audio.onerror = () => {
      $("audioStatus").textContent = `Todavía no hay audio guardado para “${word.zap}”. Grábalo con una persona hablante desde la tarjeta.`;
    };
    await audio.play();
  } catch {
    $("audioStatus").textContent = `Todavía no hay audio guardado para “${word.zap}”.`;
  }
}

function updateStats() {
  $("knownCount").textContent = known.size;
  $("totalCount").textContent = words.length;
  $("quizScore").textContent = quizScore;
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab, .panel").forEach((el) => el.classList.remove("active"));
    tab.classList.add("active");
    $(tab.dataset.tab).classList.add("active");
  });
});

function renderCard() {
  const word = filtered[cardIndex];
  showingBack = false;
  $("cardDeck").textContent = deckNames[word.deck];
  $("cardFront").textContent = word.zap;
  $("cardPronunciation").textContent = `[${word.pron}]`;
  $("cardBack").textContent = word.es;
  $("cardBack").hidden = true;
  $("cardHint").hidden = false;
  $("cardPosition").textContent = `${cardIndex + 1} de ${filtered.length}`;
  $("markKnown").textContent = known.has(word.zap) ? "Aprendida ✓" : "Ya me la sé";
}

$("deckSelect").addEventListener("change", (event) => {
  filtered = event.target.value === "all"
    ? words
    : words.filter((word) => word.deck === event.target.value);
  cardIndex = 0;
  renderCard();
});

$("flashcard").addEventListener("click", () => {
  showingBack = !showingBack;
  $("cardBack").hidden = !showingBack;
  $("cardHint").hidden = showingBack;
});

$("nextCard").addEventListener("click", () => {
  cardIndex = (cardIndex + 1) % filtered.length;
  renderCard();
});

$("prevCard").addEventListener("click", () => {
  cardIndex = (cardIndex - 1 + filtered.length) % filtered.length;
  renderCard();
});

$("markKnown").addEventListener("click", () => {
  const word = filtered[cardIndex];
  known.has(word.zap) ? known.delete(word.zap) : known.add(word.zap);
  localStorage.setItem("dizhsa-known", JSON.stringify([...known]));
  updateStats();
  renderCard();
});


$("listenCard").addEventListener("click", () => playPronunciation(filtered[cardIndex]));
$("listenQuiz").addEventListener("click", () => { if (quizWord) playPronunciation(quizWord); });
$("recordCard").addEventListener("click", async () => {
  const word = filtered[cardIndex];
  if (recorder && recorder.state === "recording") {
    recorder.stop();
    return;
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recordedChunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (event) => recordedChunks.push(event.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(recordedChunks, { type: recorder.mimeType || "audio/webm" });
      await saveRecording(word, blob);
      $("recordCard").textContent = "🎙️ Grabar pronunciación";
      $("audioStatus").textContent = `Audio guardado para “${word.zap}”. Toca Escuchar para oírlo.`;
    };
    recorder.start();
    $("recordCard").textContent = "⏹️ Detener grabación";
    $("audioStatus").textContent = `Grabando “${word.zap}”… di la palabra y toca Detener.`;
  } catch {
    $("audioStatus").textContent = "No pude usar el micrófono. Revisa el permiso del navegador.";
  }
});

function shuffle(items) {
  return [...items].sort(() => Math.random() - 0.5);
}

function refillQuizQueue() {
  quizQueue = shuffle(words);
}
function scheduleRepeats(word) {
  for (let repeat = 0; repeat < 2; repeat += 1) {
    const gap = 2 + Math.floor(Math.random() * 3); // después de 2 a 4 palabras
    const position = Math.min(quizQueue.length, gap + repeat * 3);
    quizQueue.splice(position, 0, word);
  }
}
function newQuiz() {
  clearTimeout(quizTimer);
  quizAnswered = false;
  if (!quizQueue.length) refillQuizQueue();
  quizWord = quizQueue.shift();
  const wrong = shuffle(words.filter((word) => word.es !== quizWord.es)).slice(0, 3);
  const options = shuffle([quizWord, ...wrong]);

  $("quizWord").textContent = quizWord.zap;
  $("quizPronunciation").textContent = `[${quizWord.pron}]`;
  $("quizResult").textContent = "Elige una respuesta.";
  $("quizOptions").innerHTML = options.map((word) =>
    `<button data-answer="${word.es}">${word.es}</button>`).join("");

  document.querySelectorAll("#quizOptions button").forEach((button) => {
    button.addEventListener("click", () => {
      if (quizAnswered) return;
      quizAnswered = true;
      const correct = button.dataset.answer === quizWord.es;
      button.classList.add(correct ? "correct" : "wrong");
      if (correct) {
        quizScore += 1;
        localStorage.setItem("dizhsa-quiz-score", String(quizScore));
        $("quizResult").textContent = `¡Correcto! ${quizWord.zap} significa “${quizWord.es}”. Sigue la otra…`;
        quizTimer = setTimeout(newQuiz, 900);
      } else {
        scheduleRepeats(quizWord);
        $("quizResult").textContent = `Casi. ${quizWord.zap} significa “${quizWord.es}”. Te la repito dos veces más, repartida entre otras palabras.`;
        document.querySelectorAll("#quizOptions button").forEach((option) => {
          if (option.dataset.answer === quizWord.es) option.classList.add("correct");
        });
        quizTimer = setTimeout(newQuiz, 1800);
      }
      updateStats();
    });
  });
}

$("nextQuiz").addEventListener("click", newQuiz);

function renderWords(query = "") {
  const clean = query.trim().toLowerCase();
  const list = words.filter((word) =>
    !clean || word.zap.toLowerCase().includes(clean) || word.es.toLowerCase().includes(clean));
  $("wordList").innerHTML = list.map((word) => `
    <li>
      <span><strong>${word.zap}</strong><small>[${word.pron}] · ${deckNames[word.deck]}</small></span>
      <span>${word.es}</span>
    </li>`).join("") || "<li>No encontré esa palabra todavía.</li>";
}

$("search").addEventListener("input", (event) => renderWords(event.target.value));

updateStats();
renderCard();
newQuiz();
renderWords();

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}


$("copyHelp").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("helpMessage").value);
    $("copyStatus").textContent = "Mensaje copiado. Pégalo donde quieras pedir ayuda.";
  } catch {
    $("helpMessage").select();
    $("copyStatus").textContent = "Seleccioné el mensaje para que lo copies.";
  }
});
