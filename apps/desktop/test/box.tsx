// The box to speak in, by itself on a page. What it is told and what is chosen in it goes through box.test.mts.
import "@daoris/ui/style.css";
import { createRoot } from "react-dom/client";
import type { Runs } from "../src/renderer/src/core/running.ts";
import { Box } from "../src/renderer/src/parts/Box.tsx";

declare global { interface Window { run: Runs; chose: (choice: object) => void } }

createRoot(document.body.appendChild(document.createElement("div"))).render(<Box draftId="test" run={window.run} onRun={choice => window.chose(choice)} onSend={async () => {}} />);
