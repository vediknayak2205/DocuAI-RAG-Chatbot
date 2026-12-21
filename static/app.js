
// =====================================
// DocuAI 2.0 - Interactive Functionality
// =====================================

const $ = (selector) => document.querySelector(selector);

const chat = $("#chat");
const statusEl = $("#status");
const uploadForm = $("#upload");
const pdfInput = $("#pdf-input");
const dropZone = $("#drop-zone");
const fileList = $("#file-list");
const uploadBtn = $("#upload-btn");

const progressContainer = $("#progress-container");
const progressBar = $("#progress-bar");
const progressText = $("#progress-text");

const documentInfo = $("#document-info");
const documentCount = $("#document-count");

const askForm = $("#ask");
const questionInput = $("#question");
const sendBtn = $("#send-btn");

const newChatBtn = $("#new-chat");
const downloadBtn = $("#download");
const themeToggle = $("#theme-toggle");

const sidebar = $("#sidebar");
const menuToggle = $("#menu-toggle");
const sidebarOverlay = $("#sidebar-overlay");

const welcomeTemplate = $("#welcome-screen").cloneNode(true);

const MAX_FILES = 10;
const MAX_SIZE = 50 * 1024 * 1024;

let selectedFiles = [];
let history = [];
let documentsReady = false;
let busy = false;


// =====================================
// Utility functions
// =====================================

function setStatus(message, type = "") {
    statusEl.textContent = message;
    statusEl.className = "status-message " + type;
}

function formatSize(bytes) {
    if (bytes < 1024) {
        return bytes + " B";
    }

    if (bytes < 1024 * 1024) {
        return (bytes / 1024).toFixed(1) + " KB";
    }

    return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function scrollToBottom() {
    chat.scrollTop = chat.scrollHeight;
}

function updateControls() {
    uploadBtn.disabled = busy || selectedFiles.length === 0;

    questionInput.disabled = busy || !documentsReady;
    sendBtn.disabled = busy || !documentsReady;

    newChatBtn.disabled = busy;
    pdfInput.disabled = busy;

    downloadBtn.disabled = history.length === 0;

    document.querySelectorAll(".remove-file").forEach(button => {
        button.disabled = busy;
    });

    document.querySelectorAll(".suggestion-card").forEach(button => {
        button.disabled = busy;
    });
}

function setBusy(value) {
    busy = value;
    updateControls();
}

async function requestJSON(url, options) {
    const response = await fetch(url, options);

    let data;

    try {
        data = await response.json();
    } catch {
        throw new Error(
            "Server returned an unexpected response. Please try again."
        );
    }

    if (!response.ok) {
        throw new Error(data.error || "Request failed.");
    }

    return data;
}


// =====================================
// Light and dark mode
// =====================================

function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;

    themeToggle.setAttribute(
        "aria-label",
        theme === "dark"
            ? "Switch to light mode"
            : "Switch to dark mode"
    );

    themeToggle.title =
        theme === "dark" ? "Light mode" : "Dark mode";

    if (theme === "dark") {
        themeToggle.innerHTML = `
            <svg width="20" height="20"
                 viewBox="0 0 24 24"
                 fill="none"
                 stroke="currentColor"
                 stroke-width="1.7">
                <circle cx="12" cy="12" r="4"/>
                <path d="M12 2v2M12 20v2
                         M2 12h2M20 12h2
                         M4.9 4.9l1.4 1.4
                         M17.7 17.7l1.4 1.4
                         M4.9 19.1l1.4-1.4
                         M17.7 6.3l1.4-1.4"/>
            </svg>
        `;
    } else {
        themeToggle.innerHTML = `
            <svg width="20" height="20"
                 viewBox="0 0 24 24"
                 fill="none"
                 stroke="currentColor"
                 stroke-width="1.7">
                <path d="M20.9 13.35A9 9 0 0 1
                         10.65 3.1 9 9 0 1 0
                         20.9 13.35Z"/>
            </svg>
        `;
    }
}

let savedTheme = "light";

try {
    savedTheme = localStorage.getItem("docuai-theme") || "light";
} catch {
    // Continue if browser storage is unavailable.
}

applyTheme(savedTheme === "dark" ? "dark" : "light");

themeToggle.addEventListener("click", () => {
    const current = document.documentElement.dataset.theme;
    const next = current === "dark" ? "light" : "dark";

    applyTheme(next);

    try {
        localStorage.setItem("docuai-theme", next);
    } catch {
        // Theme still works without browser storage.
    }
});


// =====================================
// Mobile sidebar
// =====================================

function openSidebar() {
    sidebar.classList.add("open");
    sidebarOverlay.hidden = false;
    menuToggle.setAttribute("aria-expanded", "true");
}

function closeSidebar() {
    sidebar.classList.remove("open");
    sidebarOverlay.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
}

menuToggle.setAttribute("aria-expanded", "false");

menuToggle.addEventListener("click", () => {
    if (sidebar.classList.contains("open")) {
        closeSidebar();
    } else {
        openSidebar();
    }
});

sidebarOverlay.addEventListener("click", closeSidebar);

window.addEventListener("resize", () => {
    if (window.innerWidth > 768) {
        closeSidebar();
    }
});


// =====================================
// PDF selection and validation
// =====================================

function addFiles(files) {
    if (busy) return;

    const incoming = Array.from(files);

    if (!incoming.length) return;

    const updated = [...selectedFiles];

    for (const file of incoming) {
        if (!file.name.toLowerCase().endsWith(".pdf")) {
            setStatus("Only PDF files are supported.", "error");
            return;
        }

        if (file.size === 0) {
            setStatus("Empty PDF files are not supported.", "error");
            return;
        }

        const duplicate = updated.some(existing =>
            existing.name === file.name &&
            existing.size === file.size &&
            existing.lastModified === file.lastModified
        );

        if (!duplicate) {
            updated.push(file);
        }
    }

    if (updated.length > MAX_FILES) {
        setStatus("Maximum 10 PDF files allowed.", "error");
        return;
    }

    const totalSize = updated.reduce(
        (total, file) => total + file.size,
        0
    );

    if (totalSize > MAX_SIZE) {
        setStatus(
            "Total PDF size cannot exceed 50 MB.",
            "error"
        );
        return;
    }

    selectedFiles = updated;

    renderFiles();

    setStatus(
        `${selectedFiles.length} PDF(s) selected · ${formatSize(totalSize)}`
    );

    if (documentsReady) {
        setStatus(
            "New selection ready. Process documents to replace the current collection."
        );
    }
}

function renderFiles() {
    fileList.replaceChildren();

    selectedFiles.forEach((file, index) => {
        const item = document.createElement("div");
        item.className = "file-item";

        const icon = document.createElement("span");
        icon.className = "file-icon";
        icon.textContent = "▤";

        const details = document.createElement("div");
        details.className = "file-details";

        const name = document.createElement("span");
        name.className = "file-name";
        name.textContent = file.name;
        name.title = file.name;

        const size = document.createElement("span");
        size.className = "file-size";
        size.textContent = formatSize(file.size);

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "remove-file";
        remove.textContent = "×";
        remove.setAttribute(
            "aria-label",
            "Remove " + file.name
        );

        remove.addEventListener("click", () => {
            if (busy) return;

            selectedFiles.splice(index, 1);

            renderFiles();

            const total = selectedFiles.reduce(
                (sum, f) => sum + f.size,
                0
            );

            setStatus(
                selectedFiles.length
                    ? `${selectedFiles.length} PDF(s) selected · ${formatSize(total)}`
                    : "No new PDFs selected."
            );
        });

        details.append(name, size);
        item.append(icon, details, remove);
        fileList.append(item);
    });

    updateControls();
}

pdfInput.addEventListener("change", () => {
    addFiles(pdfInput.files);
    pdfInput.value = "";
});


// =====================================
// Drag and drop
// =====================================

["dragenter", "dragover"].forEach(eventName => {
    dropZone.addEventListener(eventName, event => {
        event.preventDefault();

        if (!busy) {
            dropZone.classList.add("dragover");
        }
    });
});

["dragleave", "drop"].forEach(eventName => {
    dropZone.addEventListener(eventName, event => {
        event.preventDefault();
        dropZone.classList.remove("dragover");
    });
});

dropZone.addEventListener("drop", event => {
    if (!busy) {
        addFiles(event.dataTransfer.files);
    }
});


// =====================================
// PDF upload with actual progress
// =====================================

function uploadDocuments(formData) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();

        xhr.open("POST", "/upload");

        xhr.upload.addEventListener("progress", event => {
            if (event.lengthComputable) {
                const percent = Math.round(
                    (event.loaded / event.total) * 100
                );

                progressBar.style.width = percent + "%";

                progressText.textContent =
                    `Uploading PDFs... ${percent}%`;
            }
        });

        xhr.upload.addEventListener("load", () => {
            progressBar.style.width = "100%";

            progressText.textContent =
                "Upload complete. Processing and indexing documents...";
        });

        xhr.addEventListener("load", () => {
            let data;

            try {
                data = JSON.parse(xhr.responseText);
            } catch {
                reject(new Error(
                    "Server returned an unexpected response."
                ));
                return;
            }

            if (xhr.status >= 200 && xhr.status < 300) {
                resolve(data);
            } else {
                reject(new Error(
                    data.error || "Document upload failed."
                ));
            }
        });

        xhr.addEventListener("error", () => {
            reject(new Error(
                "Network error. Please check your connection."
            ));
        });

        xhr.addEventListener("abort", () => {
            reject(new Error("Upload was cancelled."));
        });

        xhr.send(formData);
    });
}

uploadForm.addEventListener("submit", async event => {
    event.preventDefault();

    if (busy || !selectedFiles.length) return;

    const formData = new FormData();

    selectedFiles.forEach(file => {
        formData.append("pdfs", file);
    });

    setBusy(true);

    progressContainer.hidden = false;
    progressBar.style.width = "0%";
    progressText.textContent = "Preparing upload...";

    setStatus("Uploading documents...");

    try {
        const data = await uploadDocuments(formData);

        documentsReady = true;

        progressBar.style.width = "100%";
        progressText.textContent = "Documents processed successfully.";

        setStatus(
            `${data.files.length} PDF(s) · ${data.chunks} passages indexed`,
            "success"
        );

        documentInfo.hidden = false;

        documentCount.textContent =
            `${data.files.length} document(s) ready`;

        history = [];

        restoreWelcome();

        selectedFiles = [];
        renderFiles();

        closeSidebar();

    } catch (error) {
        setStatus(error.message, "error");

        progressContainer.hidden = true;

    } finally {
        setBusy(false);
    }
});


// =====================================
// Welcome screen
// =====================================

function restoreWelcome() {
    chat.replaceChildren(
        welcomeTemplate.cloneNode(true)
    );
}

function removeWelcome() {
    const welcome = $("#welcome-screen");

    if (welcome) {
        welcome.remove();
    }
}


// =====================================
// Chat messages
// =====================================

function addMessage(role, text, sources = [], isError = false) {
    removeWelcome();

    const message = document.createElement("div");

    message.className =
        "message " + role + (isError ? " error" : "");

    const body = document.createElement("div");
    body.className = "message-body";

    if (role === "assistant") {
        const avatar = document.createElement("div");
        avatar.className = "message-avatar";
        avatar.textContent = "D";

        const name = document.createElement("div");
        name.className = "message-name";
        name.textContent = "DocuAI";

        message.append(avatar);
        body.append(name);
    }

    const content = document.createElement("div");
    content.className = "message-content";

    // Use textContent to prevent unsafe HTML injection.
    content.textContent = text;

    body.append(content);

    if (role === "assistant" && !isError) {
        const actions = document.createElement("div");
        actions.className = "message-actions";

        const copy = document.createElement("button");
        copy.type = "button";
        copy.className = "copy-btn";
        copy.textContent = "Copy answer";

        copy.addEventListener("click", async () => {
            try {
                await navigator.clipboard.writeText(text);

                copy.textContent = "Copied!";

                setTimeout(() => {
                    copy.textContent = "Copy answer";
                }, 1500);

            } catch {
                copy.textContent = "Copy unavailable";

                setTimeout(() => {
                    copy.textContent = "Copy answer";
                }, 1500);
            }
        });

        actions.append(copy);
        body.append(actions);
    }

    if (sources.length) {
        body.append(createSources(sources));
    }

    message.append(body);
    chat.append(message);

    if (!isError) {
        history.push({
            role,
            text,
            sources
        });
    }

    updateControls();
    scrollToBottom();

    return message;
}


// =====================================
// Source citations
// =====================================

function createSources(sources) {
    const container = document.createElement("div");
    container.className = "sources";

    const title = document.createElement("div");
    title.className = "sources-title";
    title.textContent = "Retrieved Sources";

    container.append(title);

    sources.forEach(source => {
        const detail = document.createElement("details");
        detail.className = "source-card";

        const summary = document.createElement("summary");

        summary.textContent =
            `[${source.id}] ${source.file} · Page ${source.page}`;

        const excerpt = document.createElement("p");
        excerpt.className = "source-excerpt";
        excerpt.textContent = source.excerpt;

        detail.append(summary, excerpt);
        container.append(detail);
    });

    return container;
}


// =====================================
// AI typing indicator
// =====================================

function showTyping() {
    const message = document.createElement("div");
    message.className = "message assistant";

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "D";

    const body = document.createElement("div");
    body.className = "message-body";

    const name = document.createElement("div");
    name.className = "message-name";
    name.textContent = "DocuAI";

    const indicator = document.createElement("div");
    indicator.className = "typing-indicator";

    indicator.setAttribute(
        "aria-label",
        "Generating answer"
    );

    for (let i = 0; i < 3; i++) {
        indicator.append(document.createElement("span"));
    }

    body.append(name, indicator);
    message.append(avatar, body);

    chat.append(message);

    scrollToBottom();

    return message;
}


// =====================================
// Ask questions
// =====================================

async function askQuestion(question) {
    question = question.trim();

    if (!question || busy) return;

    if (!documentsReady) {
        setStatus("Please upload and process PDFs first.", "error");

        if (window.innerWidth <= 768) {
            openSidebar();
        }

        return;
    }

    if (question.length > 1500) {
        setStatus(
            "Question cannot exceed 1500 characters.",
            "error"
        );
        return;
    }

    setBusy(true);

    questionInput.value = "";
    resizeInput();

    addMessage("user", question);

    const typing = showTyping();

    try {
        const data = await requestJSON("/ask", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                question
            })
        });

        typing.remove();

        addMessage(
            "assistant",
            data.answer,
            Array.isArray(data.sources) ? data.sources : []
        );

    } catch (error) {
        typing.remove();

        addMessage(
            "assistant",
            error.message,
            [],
            true
        );

        if (error.message.includes("Upload documents first")) {
            documentsReady = false;
            documentInfo.hidden = true;

            setStatus(
                "Session expired. Please upload your PDFs again.",
                "error"
            );
        }

    } finally {
        setBusy(false);

        if (documentsReady) {
            questionInput.focus();
        }
    }
}

askForm.addEventListener("submit", event => {
    event.preventDefault();

    askQuestion(questionInput.value);
});


// =====================================
// Suggested questions
// =====================================

chat.addEventListener("click", event => {
    const button = event.target.closest(".suggestion-card");

    if (!button || busy) return;

    const question = button.dataset.question;

    if (!documentsReady) {
        setStatus(
            "Upload and process your PDFs first.",
            "error"
        );

        if (window.innerWidth <= 768) {
            openSidebar();
        } else {
            pdfInput.focus();
        }

        return;
    }

    askQuestion(question);
});


// =====================================
// Auto-resize question input
// =====================================

function resizeInput() {
    questionInput.style.height = "auto";

    questionInput.style.height =
        Math.min(questionInput.scrollHeight, 150) + "px";
}

questionInput.addEventListener("input", resizeInput);

questionInput.addEventListener("keydown", event => {
    if (
        event.key === "Enter" &&
        !event.shiftKey &&
        !event.isComposing
    ) {
        event.preventDefault();

        if (!busy && documentsReady) {
            askForm.requestSubmit();
        }
    }
});


// =====================================
// New chat
// =====================================

newChatBtn.addEventListener("click", async () => {
    if (busy) return;

    if (history.length || documentsReady || selectedFiles.length) {
        const confirmed = window.confirm(
            "Start a new chat? Current documents and conversation will be cleared."
        );

        if (!confirmed) return;
    }

    setBusy(true);

    try {
        await requestJSON("/reset", {
            method: "POST"
        });

        selectedFiles = [];
        history = [];
        documentsReady = false;

        pdfInput.value = "";
        questionInput.value = "";

        documentInfo.hidden = true;
        progressContainer.hidden = true;
        progressBar.style.width = "0%";

        renderFiles();
        restoreWelcome();
        resizeInput();

        setStatus("");

    } catch (error) {
        setStatus(error.message, "error");

    } finally {
        setBusy(false);
    }
});


// =====================================
// Export conversation
// =====================================

downloadBtn.addEventListener("click", () => {
    if (!history.length) {
        setStatus("No conversation to export.");
        return;
    }

    const lines = [
        "DocuAI - Document Intelligence",
        "Conversation Export",
        new Date().toLocaleString(),
        "================================",
        ""
    ];

    history.forEach(message => {
        lines.push(
            message.role.toUpperCase() + ":"
        );

        lines.push(message.text);

        if (message.sources.length) {
            lines.push("");
            lines.push("Retrieved Sources:");

            message.sources.forEach(source => {
                lines.push(
                    `[${source.id}] ${source.file} - Page ${source.page}`
                );

                lines.push(source.excerpt);
            });
        }

        lines.push("");
    });

    const blob = new Blob(
        [lines.join("\n")],
        { type: "text/plain;charset=utf-8" }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = "docuai-conversation.txt";

    document.body.append(link);

    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
});


// =====================================
// Initialize application
// =====================================

renderFiles();
updateControls();
resizeInput();
