(async () => {
  const report = document.createElement("pre");
  report.id = "qa-report";
  report.style.cssText = "white-space:pre-wrap;background:white;padding:20px";
  document.body.prepend(report);
  const log = [];
  function note(value) {
    log.push(value);
    report.textContent = JSON.stringify(log, null, 2);
  }
  const save = (name, body) =>
    fetch("/qa-save/" + name, { method: "POST", body });
  try {
    const fixture = await (
      await fetch("qa/fixtures/modern-praise.json")
    ).json();
    applySettingsSnapshot(structuredClone(fixture.data));
    const original = JSON.stringify(fixture.data);
    note({
      game: fixture.name,
      brand: getCurrentBrand().id,
      cards: currentCards.length,
      items: currentItems.length,
    });
    const mode = new URLSearchParams(location.search).get("qa");
    if (mode === "smoke") {
      const cards = currentCards.slice(0, 2);
      for (const brand of ["all-occasions-bingo", "all-occasions-printables"]) {
        if (brandSelect.value !== brand) {
          brandSelect.value = brand;
          brandSelect.dispatchEvent(new Event("change"));
        }
        const start = JSON.stringify(getSettingsSnapshot());
        for (const type of ["cards-full", "cards-two-up", "extras"]) {
          const result = await createNativeProductionPdf(2, type, cards);
          await save(`${brand}-${type}-smoke.pdf`, result.blob);
          note({
            brand,
            type,
            pages: result.pageCount,
            bytes: result.blob.size,
            ms: Math.round(result.elapsedMs),
            unchanged: start === JSON.stringify(getSettingsSnapshot()),
          });
        }
      }
    } else if (mode === "integration") {
      const assert = (condition, message) => {
        if (!condition) throw Error(message);
      };
      brandSelect.value = "all-occasions-bingo";
      brandSelect.dispatchEvent(new Event("change"));
      assert(
        [...document.querySelectorAll("#exportQuantities input:checked")]
          .map((el) => +el.value)
          .join(",") === "50,100,200,300",
        "AOB quantity defaults",
      );
      const realDownload = downloadBlob,
        realRender = createNativeProductionPdf;
      const downloads = [];
      downloadBlob = (blob, name) => downloads.push({ blob, name });
      let fail = true;
      const calls = [];
      createNativeProductionPdf = async (count, type, cards, onProgress) => {
        calls.push({ count, type, cards });
        if (fail && type === "cards-two-up")
          throw Error("Injected recoverable failure");
        return realRender(count, type, cards, onProgress);
      };
      const before = JSON.stringify(getSettingsSnapshot());
      await musicProduction.start({ quantities: [50], destination: "zip" });
      assert(
        musicProduction.getState().phase === "partial",
        "Partial export state",
      );
      assert(
        musicProduction.getTasks().filter((t) => t.status === "ready")
          .length === 2,
        "Successful PDFs retained",
      );
      const firstZip = await JSZip.loadAsync(downloads[0].blob);
      assert(
        Object.keys(firstZip.files).filter((name) => name.endsWith(".pdf"))
          .length === 2,
        "Partial ZIP excludes failed PDF",
      );
      fail = false;
      await musicProduction.retry("50-twoUp");
      assert(
        calls.length === 4 && calls[1].cards === calls[3].cards,
        "Retry renders only failed PDF with unchanged cards",
      );
      assert(
        musicProduction.getState().phase === "complete",
        "Retry completion",
      );
      await musicProduction.downloadReadyZip();
      const zip = await JSZip.loadAsync(downloads.at(-1).blob);
      assert(
        Object.keys(zip.files).filter((name) => name.endsWith(".pdf"))
          .length === 3,
        "Complete ZIP contains three PDFs",
      );
      await save("integration-customer-files.zip", downloads.at(-1).blob);
      assert(
        JSON.stringify(getSettingsSnapshot()) === before,
        "Editor unchanged after retry",
      );
      const realPicker = window.showDirectoryPicker;
      let writes = 0;
      const existing = {
        async getDirectoryHandle() {
          return this;
        },
        async getFileHandle() {
          return {
            async createWritable() {
              writes++;
              throw Error("Must not overwrite");
            },
          };
        },
      };
      window.showDirectoryPicker = async () => existing;
      await musicProduction.start({
        quantities: [50],
        types: ["full"],
        destination: "folder",
      });
      assert(writes === 0, "Existing customer files never overwritten");
      assert(
        musicProduction.getState().phase === "partial" &&
          musicProduction.getTasks()[0].deliveryError,
        "Existing files reported",
      );
      await musicProduction.downloadReadyZip();
      const missing = {
        async getDirectoryHandle() {
          return this;
        },
        async getFileHandle(name, options) {
          if (!options?.create)
            throw Object.assign(Error("missing"), { name: "NotFoundError" });
          return {
            async createWritable() {
              return {
                async write(blob) {
                  writes++;
                  assert(blob.size > 0, "Nonempty folder file");
                },
                async close() {},
              };
            },
          };
        },
      };
      window.showDirectoryPicker = async () => missing;
      await musicProduction.start({
        quantities: [50],
        types: ["full"],
        destination: "folder",
      });
      assert(
        writes === 1 && musicProduction.getState().phase === "complete",
        "New folder file written once",
      );
      window.showDirectoryPicker = realPicker;
      createNativeProductionPdf = realRender;
      for (const type of ["cards-full", "cards-two-up", "extras"])
        await musicProduction.individual(type);
      assert(
        downloads.slice(-3).every((file) => file.blob.size > 0),
        "Direct PDF buttons use native downloads",
      );
      try {
        await musicProduction.start({ quantities: [], destination: "memory" });
        throw Error("Invalid export accepted");
      } catch (error) {
        assert(
          error.message.includes("quantities"),
          "Validation rejects empty quantities",
        );
      }
      assert(
        musicProduction.getState().phase === "failed",
        "Automation-visible validation failure",
      );
      createNativeProductionPdf = async () => {
        throw Error("Injected document failure");
      };
      await musicProduction.start({
        quantities: [50],
        types: ["full"],
        destination: "memory",
      });
      assert(
        musicProduction.getState().phase === "failed" &&
          !musicProduction.getState().busy,
        "All-document failure is explicit",
      );
      createNativeProductionPdf = realRender;
      downloadBlob = realDownload;
      brandSelect.value = "all-occasions-printables";
      brandSelect.dispatchEvent(new Event("change"));
      assert(
        [...document.querySelectorAll("#exportQuantities input:checked")]
          .map((el) => +el.value)
          .join(",") === "100",
        "AOP quantity default",
      );
      note({
        integration: "PASS",
        checks: [
          "brand quantities",
          "partial ZIP",
          "individual retry",
          "matching card object",
          "complete ZIP",
          "no overwrite",
          "folder write",
          "direct downloads",
          "automation failure state",
          "editor unchanged",
        ],
      });
    } else if (mode === "baseline" || mode === "benchmark") {
      for (const brand of ["all-occasions-bingo", "all-occasions-printables"]) {
        if (brandSelect.value !== brand) {
          brandSelect.value = brand;
          brandSelect.dispatchEvent(new Event("change"));
        }
        const originalCards = currentCards;
        currentCards = originalCards.slice(0, 10);
        for (const type of ["cards-full", "cards-two-up", "extras"]) {
          const previous = getExportSettingsSnapshot();
          applyExportMode(type);
          updateDesignSettings();
          renderCurrentOutput();
          const started = performance.now();
          const result = await createPdfBlobFromCurrentLayout(type, {
            scale: productionPdfExportScale,
            jpegQuality: productionPdfJpegQuality,
          });
          await save(`${brand}-${type}-baseline.pdf`, result.blob);
          note({
            brand,
            type,
            pages: result.pageCount,
            bytes: result.blob.size,
            ms: Math.round(performance.now() - started),
            sampleCards: 10,
          });
          if (mode === "benchmark") {
            const native = await createNativeProductionPdf(
              10,
              type,
              currentCards,
            );
            await save(`${brand}-${type}-benchmark-after.pdf`, native.blob);
            note({
              brand,
              type,
              renderer: "vector",
              pages: native.pageCount,
              bytes: native.blob.size,
              ms: Math.round(native.elapsedMs),
              sampleCards: 10,
            });
          }
          restoreExportSettings(previous);
        }
        currentCards = originalCards;
      }
    } else {
      for (const brand of ["all-occasions-bingo", "all-occasions-printables"]) {
        if (brandSelect.value !== brand) {
          brandSelect.value = brand;
          brandSelect.dispatchEvent(new Event("change"));
        }
        const before = JSON.stringify(getSettingsSnapshot());
        const started = performance.now();
        await musicProduction.start({
          quantities:
            brand === "all-occasions-bingo" ? [50, 100, 200, 300] : [100],
          destination: "memory",
        });
        for (const task of musicProduction.getTasks()) {
          if (task.status !== "ready") throw Error(task.id + ": " + task.error);
          await save(
            `${brand}-${task.quantity}-${task.type}.pdf`,
            task.result.blob,
          );
          note({
            brand,
            quantity: task.quantity,
            type: task.type,
            pages: task.result.pageCount,
            bytes: task.bytes,
            ms: Math.round(task.result.elapsedMs),
          });
        }
        await save(
          `${brand}-cards.json`,
          JSON.stringify(
            Object.fromEntries(
              (brand === "all-occasions-bingo"
                ? [50, 100, 200, 300]
                : [100]
              ).map((q) => [q, musicProduction.getCards(q)]),
            ),
          ),
        );
        note({
          brand,
          totalMs: Math.round(performance.now() - started),
          unchanged: before === JSON.stringify(getSettingsSnapshot()),
          state: musicProduction.getState().phase,
        });
      }
    }
    await save("report-" + mode + ".json", JSON.stringify(log, null, 2));
    note({
      done: true,
      sourceFixtureUnchanged: original === JSON.stringify(fixture.data),
    });
  } catch (error) {
    note({ ERROR: error.stack });
    await save("error.json", JSON.stringify(log, null, 2));
  }
})();
