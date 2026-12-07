export type PdfPageSpec =
  | {
      mode: "exact";
      orientation: "portrait" | "landscape";
      widthMm: number;
      heightMm: number;
    }
  | {
      mode: "receipt";
      widthMm: number;
      marginMm: number;
    }
  | {
      mode: "fit-page";
      orientation: "portrait" | "landscape";
      format: "a4" | "a5";
      marginMm: number;
    };

export interface PdfExportOptions {
  filename: string;
  page: PdfPageSpec;
  scale?: number;
}

const STANDARD_PAGE_MM: Record<"a4" | "a5", [number, number]> = {
  a4: [210, 297],
  a5: [148, 210],
};

/**
 * Captures a rendered DOM node cleanly (preserving Tailwind CSS v4 colors,
 * inline SVG QR codes, and local images) and saves it as a sized PDF file.
 */
export async function exportNodeToPdf(
  element: HTMLElement,
  { filename, page, scale = 2.5 }: PdfExportOptions
): Promise<void> {
  if (typeof document !== "undefined" && "fonts" in document) {
    await document.fonts.ready;
  }

  const [{ domToCanvas }, { jsPDF }] = await Promise.all([
    import("modern-screenshot"),
    import("jspdf"),
  ]);

  const canvas = await domToCanvas(element, {
    scale,
    backgroundColor: "#ffffff",
  });

  if (!canvas.width || !canvas.height) {
    throw new Error("Kanvas dokumen kosong saat membuat PDF.");
  }

  const imgData = canvas.toDataURL("image/png");

  if (page.mode === "exact") {
    const pdf = new jsPDF({
      orientation: page.orientation,
      unit: "mm",
      format: [page.widthMm, page.heightMm],
    });
    pdf.addImage(imgData, "PNG", 0, 0, page.widthMm, page.heightMm, undefined, "FAST");
    pdf.save(filename);
    return;
  }

  if (page.mode === "receipt") {
    const contentW = page.widthMm - page.marginMm * 2;
    const contentH = (canvas.height / canvas.width) * contentW;
    const pageH = Math.max(80, Number((contentH + page.marginMm * 2).toFixed(1)));
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: [page.widthMm, pageH],
    });
    pdf.addImage(
      imgData,
      "PNG",
      page.marginMm,
      page.marginMm,
      contentW,
      contentH,
      undefined,
      "FAST"
    );
    pdf.save(filename);
    return;
  }

  const [baseW, baseH] = STANDARD_PAGE_MM[page.format];
  const pageW = page.orientation === "landscape" ? baseH : baseW;
  const pageH = page.orientation === "landscape" ? baseW : baseH;
  const availW = pageW - page.marginMm * 2;
  const availH = pageH - page.marginMm * 2;
  const ratio = Math.min(availW / canvas.width, availH / canvas.height);
  const renderW = canvas.width * ratio;
  const renderH = canvas.height * ratio;
  const x = page.marginMm + (availW - renderW) / 2;

  const pdf = new jsPDF({
    orientation: page.orientation,
    unit: "mm",
    format: page.format,
  });
  pdf.addImage(imgData, "PNG", x, page.marginMm, renderW, renderH, undefined, "FAST");
  pdf.save(filename);
}
