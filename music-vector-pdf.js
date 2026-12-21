(function (root) {
  "use strict";
  const fontFiles = new Map();
  const number = (value) => Number.parseFloat(value) || 0;
  async function withTimeout(promise, message, milliseconds = 30000) {
    let timer;
    try {
      return await Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error(message)), milliseconds);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  function color(value) {
    const parts = String(value)
      .match(/[\d.]+/g)
      ?.map(Number);
    if (!parts || parts.length < 3 || parts[3] === 0) return null;
    const alpha = parts[3] ?? 1;
    return parts
      .slice(0, 3)
      .map((v) => Math.round(v * alpha + 255 * (1 - alpha)));
  }
  async function fontData(file) {
    if (!fontFiles.has(file))
      fontFiles.set(
        file,
        (async () => {
          const response = await fetch(`public/pdf-fonts/${file}.ttf`, {
            signal: AbortSignal.timeout(30000),
          });
          if (!response.ok) throw Error(`PDF font could not load: ${file}`);
          const data = new Uint8Array(await response.arrayBuffer());
          let binary = "";
          for (let start = 0; start < data.length; start += 8192)
            binary += String.fromCharCode(
              ...data.subarray(start, start + 8192),
            );
          return btoa(binary);
        })().catch((error) => {
          fontFiles.delete(file);
          throw error;
        }),
      );
    return fontFiles.get(file);
  }
  async function prepareFonts(pdf) {
    for (const [weight, suffix] of [
      [400, "Regular"],
      [500, "Medium"],
      [700, "Bold"],
      [800, "ExtraBold"],
      [900, "Black"],
    ]) {
      const name = `AlegreyaSans-${suffix}`;
      pdf.addFileToVFS(`${name}.ttf`, await fontData(name));
      pdf.addFont(`${name}.ttf`, `Alegreya${weight}`, "normal");
    }
  }
  function setFont(pdf, style) {
    const weight = number(style.fontWeight);
    if (style.fontFamily.includes("Alegreya Sans")) {
      const selected = [400, 500, 700, 800, 900].reduce((a, b) =>
        Math.abs(b - weight) < Math.abs(a - weight) ? b : a,
      );
      pdf.setFont(`Alegreya${selected}`, "normal");
    } else {
      const serif = /Georgia|Times|Didot|Bodoni/.test(style.fontFamily);
      const italic = style.fontStyle === "italic";
      pdf.setFont(
        serif ? "times" : "helvetica",
        weight >= 600
          ? italic
            ? "bolditalic"
            : "bold"
          : italic
            ? "italic"
            : "normal",
      );
    }
    pdf.setFontSize(number(style.fontSize) * 0.75);
    pdf.setTextColor(...(color(style.color) || [0, 0, 0]));
  }
  function linesFor(node) {
    const text = node.textContent;
    const range = document.createRange();
    const runs = [];
    // Word ranges preserve the browser's actual balancing and line breaks.
    for (const match of text.matchAll(/\S+|\s+/g)) {
      const start = match.index,
        end = start + match[0].length;
      range.setStart(node, start);
      range.setEnd(node, end);
      const rects = [...range.getClientRects()].filter(
        (r) => r.width > 0 && r.height > 0,
      );
      if (rects.length <= 1) {
        if (rects.length) runs.push({ text: match[0], rect: rects[0] });
      } else {
        for (let i = start; i < end; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getBoundingClientRect();
          if (rect.width > 0) runs.push({ text: text[i], rect });
        }
      }
    }
    const lines = [];
    for (const run of runs) {
      const previous = lines.at(-1);
      if (previous && Math.abs(previous.top - run.rect.top) < 1) {
        previous.text += run.text;
        previous.right = Math.max(previous.right, run.rect.right);
      } else
        lines.push({
          text: run.text,
          left: run.rect.left,
          top: run.rect.top,
          right: run.rect.right,
        });
    }
    return lines.filter((line) => line.text.trim());
  }
  async function drawSheet(pdf, sheet, resources) {
    const origin = sheet.getBoundingClientRect();
    const canvas = document.createElement("canvas");
    const metrics = canvas.getContext("2d");
    const fonts = new Set();
    function box(rect) {
      return {
        x: rect.left - origin.left,
        y: rect.top - origin.top,
        w: rect.width,
        h: rect.height,
      };
    }
    function paintBox(b, style, shadow = false) {
      const radius = Math.min(
        number(style.borderTopLeftRadius),
        b.w / 2,
        b.h / 2,
      );
      const fill = color(style.backgroundColor);
      if (shadow && style.boxShadow !== "none") {
        pdf.setFillColor(226, 226, 226);
        pdf.roundedRect(b.x + 3, b.y + 3, b.w, b.h, radius, radius, "F");
      }
      if (fill) {
        pdf.setFillColor(...fill);
        pdf.roundedRect(b.x, b.y, b.w, b.h, radius, radius, "F");
      }
      const widths = ["Top", "Right", "Bottom", "Left"].map((side) =>
        number(style[`border${side}Width`]),
      );
      if (widths.every((w) => w === widths[0]) && widths[0] > 0) {
        pdf.setDrawColor(...(color(style.borderTopColor) || [0, 0, 0]));
        pdf.setLineWidth(widths[0]);
        const inset = widths[0] / 2;
        pdf.roundedRect(
          b.x + inset,
          b.y + inset,
          b.w - widths[0],
          b.h - widths[0],
          radius,
          radius,
          "S",
        );
      } else {
        const edges = [
          [b.x, b.y, b.x + b.w, b.y],
          [b.x + b.w, b.y, b.x + b.w, b.y + b.h],
          [b.x, b.y + b.h, b.x + b.w, b.y + b.h],
          [b.x, b.y, b.x, b.y + b.h],
        ];
        ["Top", "Right", "Bottom", "Left"].forEach((side, i) => {
          if (!widths[i]) return;
          pdf.setLineWidth(widths[i]);
          pdf.setDrawColor(
            ...(color(style[`border${side}Color`]) || [0, 0, 0]),
          );
          pdf.line(...edges[i]);
        });
      }
    }
    function drawText(node) {
      const style = getComputedStyle(node.parentElement);
      setFont(pdf, style);
      fonts.add(style.fontFamily);
      const size = number(style.fontSize);
      metrics.font = `${style.fontStyle} ${style.fontWeight} ${size}px ${style.fontFamily}`;
      const ascent =
        metrics.measureText("Mg").fontBoundingBoxAscent || size * 0.85;
      for (const line of linesFor(node)) {
        let text = line.text;
        if (style.textTransform === "uppercase") text = text.toUpperCase();
        if (style.textTransform === "lowercase") text = text.toLowerCase();
        const width = pdf.getTextWidth(text);
        pdf.text(
          text,
          line.left - origin.left,
          line.top - origin.top + ascent,
          {
            baseline: "alphabetic",
            horizontalScale: width ? (line.right - line.left) / width : 1,
          },
        );
        if (style.textDecorationLine.includes("underline")) {
          pdf.setDrawColor(...(color(style.color) || [0, 0, 0]));
          pdf.setLineWidth(0.7);
          pdf.line(
            line.left - origin.left,
            line.top - origin.top + ascent + 1,
            line.right - origin.left,
            line.top - origin.top + ascent + 1,
          );
        }
      }
    }
    function drawImage(element, b, style) {
      const source = element.currentSrc || element.src;
      let cached = resources.images.get(source);
      if (!cached) {
        const imageCanvas = document.createElement("canvas");
        const scale = Math.min(
          1,
          2400 / Math.max(element.naturalWidth, element.naturalHeight),
        );
        imageCanvas.width = Math.max(
          1,
          Math.round(element.naturalWidth * scale),
        );
        imageCanvas.height = Math.max(
          1,
          Math.round(element.naturalHeight * scale),
        );
        imageCanvas
          .getContext("2d")
          .drawImage(element, 0, 0, imageCanvas.width, imageCanvas.height);
        cached = {
          data: imageCanvas.toDataURL("image/png"),
          alias: `art-${resources.images.size}`,
        };
        resources.images.set(source, cached);
        imageCanvas.width = imageCanvas.height = 0;
      }
      const paddingX =
        number(style.paddingLeft) + number(style.borderLeftWidth);
      const paddingY = number(style.paddingTop) + number(style.borderTopWidth);
      b = {
        x: b.x + paddingX,
        y: b.y + paddingY,
        w:
          b.w -
          paddingX -
          number(style.paddingRight) -
          number(style.borderRightWidth),
        h:
          b.h -
          paddingY -
          number(style.paddingBottom) -
          number(style.borderBottomWidth),
      };
      const contain = style.objectFit === "contain";
      if (contain) {
        const ratio = Math.min(
          b.w / element.naturalWidth,
          b.h / element.naturalHeight,
        );
        const w = element.naturalWidth * ratio,
          h = element.naturalHeight * ratio;
        b.x += (b.w - w) / 2;
        if (
          !style.objectPosition.includes("top") &&
          !style.objectPosition.startsWith("50% 0%")
        )
          b.y += (b.h - h) / 2;
        b.w = w;
        b.h = h;
      }
      pdf.addImage(
        cached.data,
        "PNG",
        b.x,
        b.y,
        b.w,
        b.h,
        cached.alias,
        "FAST",
      );
    }
    function walk(element) {
      const style = getComputedStyle(element);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.opacity === "0"
      )
        return;
      const rect = element.getBoundingClientRect(),
        b = box(rect);
      if (!b.w || !b.h) return;
      paintBox(b, style, element.classList.contains("square"));
      if (element.tagName === "IMG") {
        drawImage(element, b, style);
        return;
      }
      if (element.tagName === "LI" && style.display === "list-item") {
        const textNode = [...element.childNodes].find(
          (n) => n.nodeType === 3 && n.textContent.trim(),
        );
        const first = textNode && linesFor(textNode)[0];
        if (first) {
          setFont(pdf, style);
          const label =
            element.parentElement.tagName === "OL"
              ? `${[...element.parentElement.children].indexOf(element) + 1}.`
              : "\u2022";
          pdf.text(
            label,
            b.x - pdf.getTextWidth(label) - 5,
            first.top - origin.top + number(style.fontSize) * 0.9,
          );
        }
      }
      for (const child of element.childNodes) {
        if (child.nodeType === 1) walk(child);
        else if (child.nodeType === 3 && child.textContent.trim())
          drawText(child);
      }
      if (element.tagName === "A" && element.hasAttribute("href")) {
        for (const linkRect of element.getClientRects()) {
          const link = box(linkRect);
          pdf.link(link.x, link.y, link.w, link.h, { url: element.href });
        }
      }
      if (element.classList.contains("bingo-card")) {
        const pseudo = getComputedStyle(element, "::before");
        if (pseudo.content !== "none" && pseudo.display !== "none")
          paintBox(
            {
              x: b.x + number(pseudo.left),
              y: b.y + number(pseudo.top),
              w: b.w - number(pseudo.left) - number(pseudo.right),
              h: b.h - number(pseudo.top) - number(pseudo.bottom),
            },
            pseudo,
          );
      }
    }
    walk(sheet);
    return [...fonts];
  }
  async function render({
    sizing,
    pages,
    buildPage,
    onProgress = () => {},
    resources = { images: new Map() },
    loadBrandFonts = true,
  }) {
    const started = performance.now();
    const pdf = new root.jspdf.jsPDF({
      unit: "px",
      format: [sizing.sheetWidth, sizing.sheetHeight],
      orientation: sizing.orientation,
      hotfixes: ["px_scaling"],
      putOnlyUsedFonts: true,
      compress: true,
    });
    if (loadBrandFonts) await prepareFonts(pdf);
    for (let index = 0; index < pages; index++) {
      if (index)
        pdf.addPage(
          [sizing.sheetWidth, sizing.sheetHeight],
          sizing.orientation,
        );
      const { sheet, dispose } = await buildPage(index);
      try {
        await drawSheet(pdf, sheet, resources);
      } finally {
        dispose();
      }
      onProgress(index + 1, pages);
      if (index % 5 === 0)
        await new Promise((resolve) => setTimeout(resolve, 0));
    }
    const blob = pdf.output("blob");
    return {
      blob,
      pageCount: pages,
      sizeMb: blob.size / 1048576,
      elapsedMs: performance.now() - started,
      renderer: "vector",
    };
  }
  const api = { render, color, withTimeout };
  if (typeof module !== "undefined") module.exports = api;
  else root.MusicVectorPdf = api;
})(typeof window === "undefined" ? globalThis : window);
