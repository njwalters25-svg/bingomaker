(function () {
  "use strict";
  const core = window.MusicProductionCore;
  const labels = {
    full: "Full-size cards",
    twoUp: "2-up cards",
    instructions: "Instructions, song list and markers",
  };
  const selected = new Map();
  let session,
    fingerprint,
    busy = false,
    controls = [],
    phase = "idle",
    error = null,
    operation,
    filenames,
    zipFilename,
    folderName,
    individualProgress = null;
  const panel = document.getElementById("productionExports");
  const quantityControls = document.getElementById("exportQuantities");
  const results = document.getElementById("exportResults");
  const progress = document.getElementById("exportProgress");
  function configurationKey() {
    return JSON.stringify(getSettingsSnapshot());
  }
  function settledPhase() {
    if (
      session.tasks.every(
        (task) => task.status === "ready" && !task.deliveryError,
      )
    )
      return "complete";
    return session.tasks.some((task) => task.status === "ready")
      ? "partial"
      : "failed";
  }
  function selection() {
    return [...quantityControls.querySelectorAll("input:checked")].map(
      (input) => Number(input.value),
    );
  }
  function updateQuantities() {
    const brand = getCurrentBrand().id;
    const defaults = selected.get(brand) || core.quantitiesFor(brand);
    quantityControls.replaceChildren();
    for (const q of brand === "all-occasions-bingo"
      ? [50, 100, 200, 300]
      : [100, 200, 300]) {
      const label = document.createElement("label"),
        input = document.createElement("input");
      input.type = "checkbox";
      input.value = q;
      input.checked = defaults.includes(q);
      input.addEventListener("change", () => selected.set(brand, selection()));
      label.append(input, ` ${q} cards`);
      quantityControls.append(label);
    }
  }
  function state() {
    return {
      phase,
      busy,
      error,
      individual: individualProgress,
      brand: session?.brand || getCurrentBrand().id,
      tasks:
        session?.tasks.map(({ result, ...task }) => ({
          ...task,
          elapsedMs: result?.elapsedMs ?? null,
        })) || [],
    };
  }
  function publish() {
    panel.dataset.exportState = phase;
    panel.setAttribute("aria-busy", String(busy));
    results.replaceChildren();
    for (const task of session?.tasks || []) {
      const row = document.createElement("li");
      row.dataset.taskId = task.id;
      row.dataset.taskState = task.status;
      const text = `${task.quantity} cards - ${labels[task.type]}: ${task.status}`;
      row.append(
        document.createTextNode(
          `${text}${task.totalPages ? ` (${task.pagesCompleted}/${task.totalPages} pages)` : ""}${task.bytes ? ` - ${(task.bytes / 1048576).toFixed(2)} MB` : ""}${task.error || task.deliveryError ? ` - ${task.error || task.deliveryError}` : ""} `,
        ),
      );
      if (task.status === "ready") {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Download PDF";
        button.disabled = busy;
        button.addEventListener("click", () =>
          downloadBlob(task.result.blob, filenames.get(task.id)),
        );
        row.append(button);
      } else if (task.status === "failed") {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = "Retry PDF";
        button.disabled = busy;
        button.addEventListener("click", () => handle(() => retry(task.id)));
        row.append(button);
      }
      results.append(row);
    }
    const active = session?.tasks.find((task) => task.status === "rendering");
    const current =
      individualProgress?.status === "rendering" ? individualProgress : active;
    progress.textContent = current
      ? `${current.quantity} cards - ${labels[current.type]} - ${current.pagesCompleted} of ${current.totalPages || "?"} pages completed`
      : error ||
        (phase === "complete"
          ? "Export complete."
          : phase === "partial"
            ? "Some PDFs failed. Retry them individually below."
            : phase === "packaging"
              ? "Packaging customer PDFs..."
              : "");
    window.dispatchEvent(
      new CustomEvent("music-export-state", { detail: state() }),
    );
  }
  function lock(value) {
    busy = value;
    if (value) {
      controls = [
        ...new Set([
          ...form.querySelectorAll("input, select, textarea, button"),
          resetButton,
          printFullSizeButton,
          printTwoUpButton,
          printExtrasButton,
        ]),
      ].map((control) => ({ control, disabled: control.disabled }));
      controls.forEach(({ control }) => {
        control.disabled = true;
      });
    } else
      controls.forEach(({ control, disabled }) => {
        control.disabled = disabled;
      });
    publish();
  }
  function manifest() {
    return {
      ...state(),
      phase: settledPhase(),
      busy: false,
      generatedAt: new Date().toISOString(),
      renderer: "vector",
      limitBytes: core.LIMIT,
    };
  }
  async function zipReady() {
    const zip = new JSZip();
    for (const task of session.tasks.filter((t) => t.status === "ready"))
      zip.file(
        `${task.quantity} Cards/${filenames.get(task.id)}`,
        task.result.blob,
      );
    zip.file("export-manifest.json", JSON.stringify(manifest(), null, 2));
    const blob = await zip.generateAsync({
      type: "blob",
      compression: "STORE",
    });
    downloadBlob(blob, zipFilename);
    return blob;
  }
  async function folderReady(root) {
    const game = await root.getDirectoryHandle(folderName, { create: true });
    for (const task of session.tasks.filter((t) => t.status === "ready")) {
      const folder = await game.getDirectoryHandle(`${task.quantity} Cards`, {
        create: true,
      });
      const filename = filenames.get(task.id);
      try {
        await folder.getFileHandle(filename);
        task.deliveryError =
          "This file already exists. Nothing was overwritten. Download this PDF separately or choose a new destination.";
        continue;
      } catch (failure) {
        if (failure.name !== "NotFoundError") throw failure;
      }
      await writeBlobToDirectory(folder, filename, task.result.blob);
    }
  }
  async function start(options = {}) {
    if (busy) throw Error("An export is already running.");
    if (!validateReadyToExport("current"))
      throw Error(statusMessage.textContent);
    if (!window.jspdf?.jsPDF || !window.JSZip || !window.MusicVectorPdf)
      throw Error(
        "The PDF export libraries are not ready. Refresh and try again.",
      );
    const quantities = core.validateQuantities(
      getCurrentBrand().id,
      options.quantities || selection(),
    );
    if (
      options.destination &&
      !["memory", "zip", "folder"].includes(options.destination)
    )
      throw Error("Choose ZIP or folder export.");
    if (
      options.types &&
      (!Array.isArray(options.types) ||
        !options.types.length ||
        options.types.some((type) => !Object.hasOwn(core.TYPES, type)) ||
        new Set(options.types).size !== options.types.length)
    )
      throw Error("Choose a valid PDF document type.");
    let folder;
    if (options.destination === "folder") {
      if (!window.showDirectoryPicker)
        throw Error(
          "Folder export needs Chrome or Edge. Use ZIP download instead.",
        );
      folder = await window.showDirectoryPicker({
        id: "bingo-production-export",
        mode: "readwrite",
        startIn: "documents",
      });
    }
    error = null;
    individualProgress = null;
    phase = "running";
    fingerprint = configurationKey();
    nativePdfResources.images.clear();
    session = core.createSession({
      brand: getCurrentBrand().id,
      quantities,
      types: options.types,
      items: [...currentItems],
      currentCards,
      makeCards: makeUniqueCards,
      render: async (count, type, cards, onProgress) => {
        if (configurationKey() !== fingerprint)
          throw Error("The game changed during export. Start a new batch.");
        const result = await createNativeProductionPdf(
          count,
          type,
          cards,
          onProgress,
        );
        if (configurationKey() !== fingerprint)
          throw Error(
            "The game changed during export. This PDF was not included.",
          );
        return result;
      },
      changed: publish,
    });
    session.brand = getCurrentBrand().id;
    filenames = new Map(
      session.tasks.map((task) => [
        task.id,
        getProductionPdfFilename(task.quantity, task.type),
      ]),
    );
    zipFilename = `${getProductNameForFilename()}-${getCurrentBrand().id}-customer-files.zip`;
    folderName = getProductionFolderName();
    lock(true);
    try {
      await session.run();
      if (session.tasks.some((task) => task.status === "ready")) {
        phase = "packaging";
        publish();
        if (options.destination === "folder") await folderReady(folder);
        else if (options.destination !== "memory") await zipReady();
      }
      phase = settledPhase();
      if (phase === "failed")
        error = "No customer PDFs completed. Retry the failed PDFs below.";
      if (session.tasks.some((task) => task.deliveryError))
        error =
          "Some destination files already exist. Nothing was overwritten. Your generated PDFs are available below.";
      setStatus(
        phase === "complete"
          ? "Customer PDF export complete."
          : "Some customer PDFs failed. Retry only those PDFs below.",
        phase !== "complete",
      );
      return { ...state(), busy: false };
    } catch (failure) {
      error = failure.message;
      phase = "failed";
      setStatus(error, true);
      throw failure;
    } finally {
      lock(false);
    }
  }
  async function retry(id) {
    if (busy) throw Error("An export is already running.");
    if (!session || configurationKey() !== fingerprint)
      throw Error(
        "The game changed. Start a new export to avoid mixing different versions.",
      );
    phase = "running";
    error = null;
    lock(true);
    try {
      await session.retry(id);
      phase = settledPhase();
      if (phase === "failed")
        error = "No customer PDFs completed. Retry the failed PDFs below.";
      return { ...state(), busy: false };
    } catch (failure) {
      error = failure.message;
      phase = "failed";
      throw failure;
    } finally {
      lock(false);
    }
  }
  async function individual(type) {
    if (busy) throw Error("An export is already running.");
    if (!validateReadyToExport(type)) throw Error(statusMessage.textContent);
    const taskType = Object.keys(core.TYPES).find(
      (key) => core.TYPES[key] === type,
    );
    if (!taskType) throw Error("Choose a valid PDF document type.");
    phase = "running";
    error = null;
    individualProgress = {
      quantity: currentCards.length,
      type: taskType,
      status: "rendering",
      pagesCompleted: 0,
      totalPages: 0,
    };
    lock(true);
    nativePdfResources.images.clear();
    try {
      const result = await createNativeProductionPdf(
        currentCards.length,
        type,
        currentCards,
        (done, total) => {
          individualProgress.pagesCompleted = done;
          individualProgress.totalPages = total;
          publish();
        },
      );
      if (result.blob.size > core.LIMIT)
        throw Error("This PDF exceeds Etsy's 20 MB per-file limit.");
      downloadBlob(result.blob, getPdfFilename(type));
      phase = "complete";
      individualProgress.status = "ready";
      return {
        bytes: result.blob.size,
        pages: result.pageCount,
        elapsedMs: result.elapsedMs,
      };
    } catch (failure) {
      phase = "failed";
      individualProgress.status = "failed";
      error = failure.message;
      throw failure;
    } finally {
      lock(false);
    }
  }
  function handle(action) {
    return action().catch((failure) => {
      error = failure.message;
      phase = "failed";
      setStatus(error, true);
      publish();
    });
  }
  brandSelect.addEventListener("change", updateQuantities);
  document
    .getElementById("downloadFullPdf")
    .addEventListener("click", () => handle(() => individual("cards-full")));
  document
    .getElementById("downloadTwoUpPdf")
    .addEventListener("click", () => handle(() => individual("cards-two-up")));
  document
    .getElementById("downloadExtrasPdf")
    .addEventListener("click", () => handle(() => individual("extras")));
  async function downloadReadyZip() {
    if (busy || !session) throw Error("Finish an export first.");
    if (!session.tasks.some((task) => task.status === "ready"))
      throw Error("No completed PDFs are available yet.");
    lock(true);
    try {
      return await zipReady();
    } finally {
      lock(false);
    }
  }
  document
    .getElementById("downloadReadyZip")
    .addEventListener("click", () => handle(downloadReadyZip));
  updateQuantities();
  publish();
  window.musicProduction = {
    start: (options) => {
      operation = start(options).catch((failure) => {
        if (!busy) {
          error = failure.message;
          phase = "failed";
          publish();
        }
        throw failure;
      });
      return operation;
    },
    retry,
    individual,
    getState: state,
    getTasks: () => session?.tasks || [],
    getCards: (quantity) => session?.cards.get(quantity),
    downloadReadyZip,
    refreshQuantities: updateQuantities,
    get completion() {
      return operation;
    },
  };
})();
