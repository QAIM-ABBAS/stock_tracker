import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import { PortfolioApp } from "@/components/PortfolioApp";
import "@/styles.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root was not found in index.html");
}

createRoot(container).render(
  <BrowserRouter>
    <PortfolioApp />
  </BrowserRouter>
);
