import { memo } from "react";
import {
  DEFAULT_CHARACTER_CATALOG,
  DEFAULT_ITEM_DEFINITIONS,
} from "../../../../../../packages/engine/scenarios";
import { getSurvivorCardAsset } from "../../hud/survivorCardAssets";
import { CheckCircle2, Clock, Crown, Shield, User, Users, WifiOff } from "../../icons";
import { SurvivorSelectCard, screenKitStyles } from "../../ui/screenKit";
import styles from "../LobbyView.module.css";
import { getCharacterOwnerSeat, isCharacterTakenByOther } from "../lobbyRules";
import type { CharacterOption, LobbySeat } from "../types";

const CHARACTER_CATALOG_BY_ID = new Map(DEFAULT_CHARACTER_CATALOG.map((c) => [c.id, c]));

export interface LobbySeatListProps {
  readonly seats: readonly LobbySeat[];
  readonly hostPlayerId: string;
  readonly currentPlayerId: string | null;
  readonly characterOptions: readonly CharacterOption[];
}

export const LobbySeatList = memo(function LobbySeatList({
  seats,
  hostPlayerId,
  currentPlayerId,
  characterOptions,
}: LobbySeatListProps) {
  const connectedCount = seats.filter((seat) => seat.connected).length;
  const readyCount = seats.filter((seat) => seat.connected && seat.ready).length;

  return (
    <section className={screenKitStyles.panel} aria-label="Jogadores conectados">
      <div className={screenKitStyles.panelHeader}>
        <h2 className={screenKitStyles.panelTitle}>
          <Users size={15} color="#f1cc83" aria-hidden="true" />
          Assentos da Sala ({readyCount}/{connectedCount} prontos)
        </h2>
      </div>

      <ul className={styles.seatList}>
        {seats.map((seat, idx) => {
          const isSeatHost = seat.playerId === hostPlayerId;
          const isSeatSelf = seat.playerId === currentPlayerId;
          const chosenCharacter =
            seat.characterId !== null && seat.characterId !== ""
              ? characterOptions.find((item) => item.id === seat.characterId)
              : null;
          const seatAsset =
            seat.characterId !== null && seat.characterId !== ""
              ? getSurvivorCardAsset(seat.characterId, idx)
              : null;

          return (
            <li
              key={seat.playerId}
              className={[
                styles.seatItem,
                isSeatSelf ? styles.seatItemSelf : "",
                !seat.connected ? styles.seatItemDisconnected : "",
              ]
                .filter(Boolean)
                .join(" ")}
            >
              {seatAsset ? (
                <img
                  src={seatAsset.portraitUrl}
                  alt={chosenCharacter?.name ?? seat.playerName}
                  className={styles.seatAvatar}
                />
              ) : (
                <span className={styles.seatAvatarPlaceholder} aria-hidden="true">
                  <User size={18} />
                </span>
              )}

              <div className={styles.seatBody}>
                <div className={styles.seatNameRow}>
                  <span className={styles.seatName}>{seat.playerName}</span>
                  {isSeatHost ? (
                    <span className={styles.miniBadge}>
                      <Crown size={10} aria-hidden="true" />
                      Host
                    </span>
                  ) : null}
                  {isSeatSelf ? <span className={styles.miniBadge}>Você</span> : null}
                </div>
                <span className={styles.seatCharName}>
                  {chosenCharacter?.name ?? seat.characterId ?? "A escolher sobrevivente"}
                </span>
              </div>

              {!seat.connected ? (
                <span className={`${styles.readyPill} ${styles.readyPillOff}`}>
                  <WifiOff size={11} aria-hidden="true" />
                  Offline
                </span>
              ) : seat.ready ? (
                <span className={`${styles.readyPill} ${styles.readyPillYes}`}>
                  <CheckCircle2 size={11} aria-hidden="true" />
                  Pronto
                </span>
              ) : (
                <span className={`${styles.readyPill} ${styles.readyPillWait}`}>
                  <Clock size={11} aria-hidden="true" />
                  Aguardando
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
});

export interface LobbyCharacterGridProps {
  readonly seats: readonly LobbySeat[];
  readonly currentPlayerId: string | null;
  readonly currentCharacterId: string | null;
  readonly characterOptions: readonly CharacterOption[];
  readonly started: boolean;
  readonly onSelectCharacter: (characterId: string) => void;
}

export const LobbyCharacterGrid = memo(function LobbyCharacterGrid({
  seats,
  currentPlayerId,
  currentCharacterId,
  characterOptions,
  started,
  onSelectCharacter,
}: LobbyCharacterGridProps) {
  return (
    <section className={screenKitStyles.panel} aria-label="Seleção de personagem">
      <div className={screenKitStyles.panelHeader}>
        <h2 className={screenKitStyles.panelTitle}>
          <Shield size={15} color="#f1cc83" aria-hidden="true" />
          Escolher Sobrevivente
        </h2>
        <span className={screenKitStyles.panelMeta}>Sem duplicação na sala</span>
      </div>

      <div className={styles.characterGrid}>
        {characterOptions.map((character, idx) => {
          const ownerSeat = getCharacterOwnerSeat(seats, character.id);
          const isSelectedByMe = currentCharacterId === character.id;
          const isTakenByOther = isCharacterTakenByOther(seats, character.id, currentPlayerId);
          const catalogEntry = CHARACTER_CATALOG_BY_ID.get(character.id);
          const startingWeapons = catalogEntry
            ? catalogEntry.startingItemIds
                .map((id) => DEFAULT_ITEM_DEFINITIONS[id]?.name ?? id)
                .join(", ")
            : undefined;
          const blueSkill = catalogEntry?.skills.find((s) => s.unlockAt === "blue")?.name;

          return (
            <SurvivorSelectCard
              key={character.id}
              characterId={character.id}
              index={idx}
              name={character.name}
              role={character.role}
              startingWeapon={startingWeapons}
              blueSkill={blueSkill}
              layout="horizontal"
              selected={isSelectedByMe}
              taken={isTakenByOther}
              disabled={started}
              ownerIsSelf={isSelectedByMe}
              ownerLabel={
                ownerSeat
                  ? isSelectedByMe
                    ? "Selecionado por você"
                    : `Escolhido por ${ownerSeat.playerName}`
                  : "Disponível"
              }
              onClick={() => {
                onSelectCharacter(character.id);
              }}
            />
          );
        })}
      </div>
    </section>
  );
});
