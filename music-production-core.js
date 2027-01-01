(function (root) {
  "use strict";
  const LIMIT = 20_000_000;
  const TYPES = Object.freeze({
    full: "cards-full",
    twoUp: "cards-two-up",
    instructions: "extras",
  });
  function quantitiesFor(brand) {
    return brand === "all-occasions-bingo" ? [50, 100, 200, 300] : [100, 200, 300];
  }
  function validateQuantities(brand, quantities) {
    const allowed =
      brand === "all-occasions-bingo" ? [50, 100, 200, 300] : [100, 200, 300];
    if (
      !Array.isArray(quantities) ||
      !quantities.length ||
      quantities.some((q) => !allowed.includes(q)) ||
      new Set(quantities).size !== quantities.length
    )
      throw Error("Choose valid production quantities for this brand.");
    return [...quantities].sort((a, b) => a - b);
  }
  function createSession({
    brand,
    quantities,
    types = Object.keys(TYPES),
    items,
    currentCards,
    makeCards,
    render,
    changed = () => {},
  }) {
    quantities = validateQuantities(brand, quantities);
    if (
      !Array.isArray(types) ||
      !types.length ||
      types.some((type) => !Object.hasOwn(TYPES, type)) ||
      new Set(types).size !== types.length
    )
      throw Error("Choose a valid PDF document type.");
    const cards = new Map();
    const tasks = quantities.flatMap((quantity) =>
      types.map((type) => ({
        id: `${quantity}-${type}`,
        quantity,
        type,
        status: "pending",
        pagesCompleted: 0,
        totalPages: 0,
        bytes: 0,
        error: null,
        result: null,
      })),
    );
    let running = false;
    async function runTask(task) {
      task.status = "rendering";
      task.error = null;
      task.pagesCompleted = 0;
      task.bytes = 0;
      task.result = null;
      changed();
      try {
        if (!cards.has(task.quantity)) {
          const generated =
            currentCards?.length === task.quantity
              ? structuredClone(currentCards)
              : makeCards(items, task.quantity);
          if (
            generated.length !== task.quantity ||
            new Set(generated.map((card) => JSON.stringify(card))).size !==
              task.quantity
          )
            throw Error(
              "The set does not contain the requested number of unique cards.",
            );
          cards.set(task.quantity, generated);
        }
        const result = await render(
          task.quantity,
          TYPES[task.type],
          cards.get(task.quantity),
          (done, total) => {
            task.pagesCompleted = done;
            task.totalPages = total;
            changed();
          },
        );
        task.bytes = result.blob.size;
        if (task.bytes > LIMIT)
          throw Error(
            "This PDF exceeds Etsy's 20 MB per-file limit. It has not been included in the export.",
          );
        task.result = result;
        task.status = "ready";
      } catch (error) {
        task.status = "failed";
        task.error = error.message || String(error);
      }
      changed();
    }
    async function run(ids) {
      if (running) throw Error("An export is already running.");
      running = true;
      try {
        for (const task of tasks.filter((t) => !ids || ids.includes(t.id))) {
          if (task.status !== "ready") await runTask(task);
        }
      } finally {
        running = false;
        changed();
      }
    }
    return {
      tasks,
      cards,
      run,
      retry: (id) => {
        if (!tasks.some((t) => t.id === id))
          throw Error("Unknown export task.");
        return run([id]);
      },
      get running() {
        return running;
      },
    };
  }
  const api = {
    LIMIT,
    TYPES,
    quantitiesFor,
    validateQuantities,
    createSession,
  };
  if (typeof module !== "undefined") module.exports = api;
  else root.MusicProductionCore = api;
})(typeof window === "undefined" ? globalThis : window);
