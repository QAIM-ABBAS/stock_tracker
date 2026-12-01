import { createRoot } from "react-dom/client";

import { PortfolioApp } from "@/components/PortfolioApp";
import "@/styles.css";

const container = document.getElementById("root");
if (!container) {
  throw new Error("Root element #root was not found in index.html");
}

createRoot(container).render(<PortfolioApp />);
