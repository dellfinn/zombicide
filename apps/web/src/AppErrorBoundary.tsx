import { Component, type ErrorInfo, type ReactNode } from "react";
import { sendDevLog } from "./devLogger";
import { clearSoloMatch } from "./visual/singleplayer";

export interface AppErrorBoundaryProps {
  readonly children: ReactNode;
  readonly contextLabel?: string;
  readonly onReset?: () => void;
}

interface AppErrorBoundaryState {
  readonly error: Error | null;
  readonly componentStack: string | null;
}

/**
 * Prevents React render errors from collapsing into a silent black screen,
 * displaying the exact stack trace on screen and forwarding it to the Vite dev terminal.
 */
export class AppErrorBoundary extends Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  state: AppErrorBoundaryState = { error: null, componentStack: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error, componentStack: null };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    this.setState({ componentStack: info.componentStack ?? null });
    sendDevLog({
      level: "crash",
      message: `[${this.props.contextLabel ?? "App"}] ${error.name}: ${error.message}`,
      stack: error.stack,
      componentStack: info.componentStack ?? undefined,
    });
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    const { error, componentStack } = this.state;
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#120e0c",
          color: "#f5e6cc",
          padding: "2rem",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
        }}
      >
        <h2 style={{ color: "#ff7b5c", marginTop: 0 }}>
          Erro de renderização em {this.props.contextLabel ?? "App"}
        </h2>
        <p style={{ fontSize: "1rem", fontWeight: 700 }}>
          {error.name}: {error.message}
        </p>
        {error.stack !== undefined && error.stack !== "" ? (
          <pre
            style={{
              background: "#1c1512",
              border: "1px solid #4a3528",
              padding: "1rem",
              overflow: "auto",
              maxHeight: "35vh",
              fontSize: "0.82rem",
            }}
          >
            {error.stack}
          </pre>
        ) : null}
        {componentStack !== undefined && componentStack !== "" ? (
          <pre
            style={{
              background: "#1c1512",
              border: "1px solid #4a3528",
              padding: "1rem",
              overflow: "auto",
              maxHeight: "25vh",
              fontSize: "0.78rem",
              color: "#d4b896",
            }}
          >
            {componentStack}
          </pre>
        ) : null}
        <div style={{ display: "flex", gap: "0.75rem", marginTop: "1rem" }}>
          <button
            type="button"
            onClick={() => {
              this.setState({ error: null, componentStack: null });
              this.props.onReset?.();
            }}
            style={{
              padding: "0.6rem 1.1rem",
              background: "#8a3520",
              color: "#fff",
              border: "1px solid #d47a50",
              borderRadius: 6,
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            Voltar ao Menu
          </button>
          <button
            type="button"
            onClick={() => {
              clearSoloMatch();
              window.location.reload();
            }}
            style={{
              padding: "0.6rem 1.1rem",
              background: "#2a221d",
              color: "#f5e6cc",
              border: "1px solid #6b5344",
              borderRadius: 6,
              cursor: "pointer",
            }}
          >
            Limpar Save Solo e Recarregar
          </button>
        </div>
      </div>
    );
  }
}
