
const API_URL = "PASTE_CLOUDFLARE_WORKER_URL_HERE";

let conversations = [];
let currentChat = [];
let installedPlugins = ["AI Editor"];
let currentCategory = "all";
let editorUnlocked = false;
let currentMedia = null;
let currentTab = "photo";
let currentTool = "enhance";

function saveData() {
  localStorage.setItem("adm_chats", JSON.stringify(conversations));
  localStorage.setItem("adm_plugins", JSON.stringify(installedPlugins));
}

function loadData() {
  try {
    conversations = JSON.parse(localStorage.getItem("adm_chats") || "[]");
    installedPlugins = JSON.parse(localStorage.getItem("adm_plugins") || '["AI Editor"]');
  } catch {
    conversations = [];
    installedPlugins = ["AI Editor"];
  }

  renderHistory();
}

function showPage(page) {
  document.querySelectorAll(".page").forEach(p => p.classList.remove("active"));
  document.getElementById("page-" + page)?.classList.add("active");

  document.querySelectorAll(".nav-item").forEach(b => {
    b.classList.toggle("active", b.dataset.page === page);
  });

  document.getElementById("sidebar").classList.remove("open");
  if (window.lucide) lucide.createIcons();
}

function toggleSidebar() {
  document.getElementById("sidebar").classList.toggle("open");
}

function newChat() {
  currentChat = [];
  document.getElementById("messages").innerHTML = "";
  document.getElementById("welcome").style.display = "flex";
  showPage("chat");
  document.getElementById("messageInput").focus();
}

function renderMessage(role, text) {
  const messages = document.getElementById("messages");
  const wrapper = document.createElement("div");
  wrapper.className = "message " + role;

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.textContent = text;

  wrapper.appendChild(bubble);
  messages.appendChild(wrapper);

  document.getElementById("welcome").style.display = "none";
  messages.scrollIntoView({ block: "end", behavior: "smooth" });
}

function useSuggestion(text) {
  document.getElementById("messageInput").value = text;
  sendMessage();
}

function handleEnter(event) {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
}

async function sendMessage() {
  const input = document.getElementById("messageInput");
  const text = input.value.trim();

  if (!text) return;

  input.value = "";
  currentChat.push({ role: "user", content: text });
  renderMessage("user", text);

  const messages = document.getElementById("messages");
  const loading = document.createElement("div");
  loading.className = "message assistant";
  loading.innerHTML = '<div class="message-bubble">ADM AI is thinking...</div>';
  messages.appendChild(loading);

  try {
    if (!API_URL.startsWith("https://")) {
      throw new Error("Backend belum disambungkan. Sila tetapkan Cloudflare Worker URL.");
    }

    const response = await fetch(API_URL + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: currentChat.slice(-20)
      })
    });

    const data = await response.json();

    if (!response.ok) throw new Error(data.error || "AI request failed.");

    const answer = data.reply || "No response received.";
    currentChat.push({ role: "assistant", content: answer });

    loading.remove();
    renderMessage("assistant", answer);

    if (currentChat.filter(m => m.role === "user").length === 1) {
      conversations.unshift({
        id: Date.now(),
        title: text.slice(0, 35),
        messages: [...currentChat]
      });
    } else if (conversations.length) {
      conversations[0].messages = [...currentChat];
    }

    saveData();
    renderHistory();

  } catch (error) {
    loading.remove();
    renderMessage("assistant", "Connection error: " + error.message);
  }
}

function renderHistory() {
  const area = document.getElementById("chatHistory");
  const full = document.getElementById("fullHistory");

  const entries = conversations.map(chat => {
    return `
      <div class="history-entry" onclick="openChat(${Number(chat.id)})">
        ${escapeHTML(chat.title)}
      </div>`;
  }).join("");

  if (area) area.innerHTML = entries;
  if (full) full.innerHTML = entries || "<p>No conversations yet.</p>";
}

function openChat(id) {
  const chat = conversations.find(c => c.id === id);
  if (!chat) return;

  currentChat = [...chat.messages];
  document.getElementById("messages").innerHTML = "";
  document.getElementById("welcome").style.display = "none";

  currentChat.forEach(m => renderMessage(m.role, m.content));
  showPage("chat");
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function filterPlugins(category, button) {
  currentCategory = category;

  document.querySelectorAll(".category").forEach(b => b.classList.remove("active"));
  button.classList.add("active");
  searchPlugins();
}

function searchPlugins() {
  const query = document.getElementById("pluginSearch").value.toLowerCase();

  document.querySelectorAll(".plugin-card").forEach(card => {
    const matchesText = card.textContent.toLowerCase().includes(query);
    const matchesCategory = currentCategory === "all" ||
      card.dataset.category === currentCategory;

    card.style.display = matchesText && matchesCategory ? "" : "none";
  });
}

function installPlugin(name) {
  if (!installedPlugins.includes(name)) {
    installedPlugins.push(name);
    saveData();
  }

  alert(name + " installed successfully!");
}

function openEditor() {
  showPage("editor");

  if (editorUnlocked) {
    document.getElementById("editorAccess").hidden = true;
    document.getElementById("editorWorkspace").hidden = false;
  }
}

async function activateEditor() {
  const code = document.getElementById("accessCode").value.trim();
  const error = document.getElementById("accessError");

  error.textContent = "";

  if (!code) {
    error.textContent = "Please enter your access code.";
    return;
  }

  if (!API_URL.startsWith("https://")) {
    error.textContent = "Access service is not connected yet.";
    return;
  }

  try {
    const response = await fetch(API_URL + "/api/activate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code })
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Invalid access code.");
    }

    editorUnlocked = true;
    document.getElementById("editorAccess").hidden = true;
    document.getElementById("editorWorkspace").hidden = false;

  } catch (err) {
    error.textContent = err.message;
  }
}

function switchEditorTab(tab, button) {
  currentTab = tab;

  document.querySelectorAll(".editor-tabs button").forEach(b => b.classList.remove("active"));
  button.classList.add("active");

  const upload = document.getElementById("mediaUpload");
  upload.accept = tab === "photo" ? "image/*" : "video/*";

  document.getElementById("mediaPreview").innerHTML = "";
  document.getElementById("uploadArea").style.display = "flex";
  document.getElementById("editStatus").textContent = "";
  currentMedia = null;
}

function selectTool(tool) {
  currentTool = tool;

  document.querySelectorAll(".editor-tools button").forEach(b => {
    b.style.color = "var(--muted)";
  });

  event.currentTarget.style.color = "#b78dff";
}

function previewMedia(event) {
  const file = event.target.files[0];
  if (!file) return;

  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");

  if ((currentTab === "photo" && !isImage) ||
      (currentTab === "video" && !isVideo)) {
    alert("Please select the correct media type.");
    event.target.value = "";
    return;
  }

  if (file.size > 100 * 1024 * 1024) {
    alert("Maximum upload size is 100 MB.");
    event.target.value = "";
    return;
  }

  if (currentMedia) URL.revokeObjectURL(currentMedia);

  currentMedia = URL.createObjectURL(file);

  const preview = document.getElementById("mediaPreview");
  preview.innerHTML = "";

  const media = document.createElement(isVideo ? "video" : "img");
  media.src = currentMedia;

  if (isVideo) {
    media.controls = true;
    media.playsInline = true;
  }

  preview.appendChild(media);
  document.getElementById("uploadArea").style.display = "none";
  document.getElementById("editStatus").textContent = "File loaded. Ready for editing.";
}

async function generateEdit() {
  const prompt = document.getElementById("editPrompt").value.trim();
  const status = document.getElementById("editStatus");

  if (!currentMedia) {
    status.textContent = "Please upload a photo or video first.";
    return;
  }

  if (!prompt) {
    status.textContent = "Please enter an editing prompt.";
    return;
  }

  status.textContent =
    "Your media and prompt are ready. Connect an AI image/video provider to generate edited results.";
}

function toggleTheme() {
  document.body.classList.toggle("light");

  localStorage.setItem(
    "adm_theme",
    document.body.classList.contains("light") ? "light" : "dark"
  );
}

function saveProfile() {
  const name = document.getElementById("nameInput").value.trim();
  if (!name) return;

  localStorage.setItem("adm_name", name);
  document.getElementById("profileName").textContent = name;
  alert("Profile saved!");
}

function changeModel() {
  const model = document.getElementById("modelSelect").value;
  document.getElementById("modelName").textContent = model;
  localStorage.setItem("adm_model", model);
}

function initializeApp() {
  loadData();

  const theme = localStorage.getItem("adm_theme");
  if (theme === "light") document.body.classList.add("light");

  const name = localStorage.getItem("adm_name");
  if (name) {
    document.getElementById("profileName").textContent = name;
    document.getElementById("nameInput").value = name;
  }

  const model = localStorage.getItem("adm_model");
  if (model) {
    document.getElementById("modelSelect").value = model;
    document.getElementById("modelName").textContent = model;
  }

  if (window.lucide) lucide.createIcons();
}

initializeApp();
