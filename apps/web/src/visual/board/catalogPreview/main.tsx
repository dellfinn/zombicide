import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { FloorCatalogPreview } from "./FloorCatalogPreview";

const rootElement = document.querySelector("#root");
if (rootElement) {
  createRoot(rootElement).render(
    <StrictMode>
      <FloorCatalogPreview />
    </StrictMode>,
  );
}
