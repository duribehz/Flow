import { useRef, useState } from "react";
import { toPng } from "html-to-image";
import { ImageDown, Loader2, Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/**
 * "Imprimir" and "Descargar imagen" buttons. Both export the page's <main> (the PageFrame the
 * buttons live in); "Imprimir" prints the page's PrintSheet instead when it has one. Buttons and anything marked `data-export-ignore` are left out, so the
 * result shows the record, not the controls.
 */
export function ExportActions({ fileName }: { fileName: string }) {
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState("");

  function findRoot() {
    return anchorRef.current?.closest("main") ?? null;
  }

  function handlePrint() {
    const main = findRoot();
    // A page with a compact PrintSheet prints that instead of everything on screen.
    const root = main?.querySelector<HTMLElement>("[data-print-sheet]") ?? main;
    if (!root) return;
    const path: HTMLElement[] = [];
    for (let node = root.parentElement; node && node !== document.body; node = node.parentElement) {
      path.push(node);
    }
    root.setAttribute("data-export-root", "");
    path.forEach((node) => node.setAttribute("data-export-path", ""));
    document.body.classList.add("printing-export");

    const cleanup = () => {
      root.removeAttribute("data-export-root");
      path.forEach((node) => node.removeAttribute("data-export-path"));
      document.body.classList.remove("printing-export");
      window.removeEventListener("afterprint", cleanup);
    };
    window.addEventListener("afterprint", cleanup);
    window.print();
  }

  async function handleDownload() {
    const root = findRoot();
    if (!root) return;
    setIsExporting(true);
    setError("");
    try {
      const dataUrl = await toPng(root, {
        pixelRatio: 2,
        backgroundColor: getComputedStyle(document.body).backgroundColor || "#ffffff",
        filter: (node) =>
          !(
            node instanceof HTMLElement &&
            (node.dataset.slot === "button" || node.hasAttribute("data-export-ignore"))
          ),
      });
      const link = document.createElement("a");
      link.download = `${slugify(fileName)}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      setError("No pudimos generar la imagen.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <span ref={anchorRef} data-export-ignore className="flex flex-wrap items-center gap-2">
      <Button variant="outline" onClick={handlePrint}>
        <Printer /> Imprimir
      </Button>
      <Button variant="outline" disabled={isExporting} onClick={() => void handleDownload()}>
        {isExporting ? <Loader2 className="animate-spin" /> : <ImageDown />}
        Descargar imagen
      </Button>
      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  );
}

function slugify(value: string) {
  return (
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "flow"
  );
}
