import { memo, useState, type SyntheticEvent } from "react";
import { screenKitStyles } from "../../ui/screenKit";
import styles from "../LobbyView.module.css";

interface LocalChatMessage {
  readonly id: string;
  readonly author: string;
  readonly text: string;
}

const INITIAL_CHAT_MESSAGES: readonly LocalChatMessage[] = [
  {
    id: "sys-welcome",
    author: "Vigília",
    text: "Escolha seu sobrevivente e marque Pronto para iniciar a expedição.",
  },
];

export interface LobbyChatPanelProps {
  readonly defaultAuthor: string;
}

export const LobbyChatPanel = memo(function LobbyChatPanel({ defaultAuthor }: LobbyChatPanelProps) {
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] =
    useState<readonly LocalChatMessage[]>(INITIAL_CHAT_MESSAGES);

  function handleSendChat(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatMessages((prev) => [
      ...prev.slice(-19),
      { id: `msg-${Date.now()}`, author: defaultAuthor, text },
    ]);
    setChatInput("");
  }

  return (
    <section className={screenKitStyles.panel} aria-label="Chat da Companhia">
      <div className={screenKitStyles.panelHeader}>
        <h2 className={screenKitStyles.panelTitle}>Chat da Companhia</h2>
        <span className={screenKitStyles.panelMeta}>Sala local</span>
      </div>

      <div className={styles.chatMessages} aria-live="polite">
        {chatMessages.map((msg) => (
          <div key={msg.id}>
            <span className={styles.chatAuthor}>{msg.author}:</span>
            <span>{msg.text}</span>
          </div>
        ))}
      </div>

      <form className={styles.chatForm} onSubmit={handleSendChat}>
        <input
          type="text"
          className={styles.input}
          placeholder="Digite uma mensagem..."
          value={chatInput}
          maxLength={140}
          onChange={(e) => {
            setChatInput(e.target.value);
          }}
        />
        <button type="submit" className={screenKitStyles.btnSecondary}>
          Enviar
        </button>
      </form>
    </section>
  );
});
