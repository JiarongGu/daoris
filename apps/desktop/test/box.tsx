// The box to speak in, by itself on a page. What it is told and what is chosen in it goes through box.test.mts.
import "@daoris/ui/style.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { Runs } from "../src/renderer/src/core/running.ts";
import { Box } from "../src/renderer/src/parts/Box.tsx";

declare global { interface Window { run: Runs; chose: (choice: object) => void } }

/** What is chosen holds, as in a conversation. */
function Page() {
  const [{ standing, ...choice }, set] = useState(window.run);
  return <Box draftId="test" run={{ ...choice, standing }} now={window.run.maker} choice={choice} sources={[{ id: "people", trigger: "@", title: "people", items: [{ id: "zoe", label: "Zoe" }] }]} onRun={choice => { window.chose(choice); set({ ...window.run, ...choice as Partial<Runs> }); }} onSend={async () => {}} />;
}
createRoot(document.body.appendChild(document.createElement("div"))).render(<Page />);
