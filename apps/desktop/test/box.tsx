// The box to speak in, by itself on a page. What it is told and what is chosen in it goes through box.test.mts.
import "@daoris/ui/style.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { Runs } from "../src/renderer/src/core/running.ts";
import { Box } from "../src/renderer/src/parts/Box.tsx";

declare global { interface Window { run: Runs; chose: (choice: object) => void } }

/** What is chosen holds, as in a conversation. */
function Page() {
  const [run, set] = useState(window.run);
  return <Box draftId="test" run={run} now={window.run.maker} choice={run} onRun={choice => { window.chose(choice); set({ ...run, ...choice as Partial<Runs> }); }} onSend={async () => {}} />;
}
createRoot(document.body.appendChild(document.createElement("div"))).render(<Page />);
