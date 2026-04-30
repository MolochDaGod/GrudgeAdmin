import { createRoot } from "react-dom/client";
import { setBaseUrl, setAuthTokenGetter } from "@workspace/api-client-react";
import { getAdminToken } from "./lib/auth";
import App from "./App";
import "./index.css";

setBaseUrl("/api");
setAuthTokenGetter(() => getAdminToken());

createRoot(document.getElementById("root")!).render(<App />);
