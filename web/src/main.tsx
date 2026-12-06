import "./polyfill";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./calm.css";
import "./board.css";
import "./hunch.css";
import App from "./App";
import { WalletProviders } from "./wallet";
import { BRAND } from "./brand";

document.title = `${BRAND.name} · ${BRAND.tagline}`;

createRoot(document.getElementById("root")!).render(<WalletProviders><App /></WalletProviders>);
