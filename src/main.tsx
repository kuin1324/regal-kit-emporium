import { createRoot } from "react-dom/client";
import { loadImportedCatalog } from "./lib/importedCatalog";
import "./index.css";
import "./i18n";

const root = createRoot(document.getElementById("root")!);
root.render(<p role="status" className="p-8 text-center">Loading collection…</p>);
async function start() {
  let failed = false;
  try { await loadImportedCatalog(); } catch { failed = true; }
  const { default: App } = await import("./App.tsx");
  root.render(<>{failed && <div role="alert" className="relative z-[100] bg-background p-3 text-center text-sm">New product imports could not be loaded. <button className="underline" onClick={() => window.location.reload()}>Try again</button></div>}<App /></>);
}
start();
