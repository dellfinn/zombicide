import { Component, type ReactNode } from "react";

export class StudioCanvasErrorBoundary extends Component<
  { readonly children: ReactNode },
  { readonly hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: "grid",
            placeItems: "center",
            height: "100%",
            color: "#f3d79b",
            fontSize: 13,
          }}
        >
          Não foi possível inicializar o contexto WebGL para o Debug Studio 3D.
        </div>
      );
    }
    return this.props.children;
  }
}
