import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Backpack,
  Castle,
  Dices,
  DoorOpen,
  Flame,
  Footprints,
  Search,
  Settings,
  Shield,
  Skull,
  Sparkles,
  Swords,
} from "./visual/icons";
import {
  ActionPips,
  ArmorRollOverlay,
  CombatDiceOverlay,
  DangerBadge,
  DangerTrackBar,
  EndTurnButton,
  ExtraActivationBanner,
  HealthPips,
  NecromancerSpawnOverlay,
  OrnateButton,
  OrnateDialog,
  OrnateFrame,
  OrnatePopover,
  SearchRevealOverlay,
  SpawnCardOverlay,
} from "./visual/ui";

type ActiveEventId =
  | "spawn_normal"
  | "double_spawn"
  | "extra_activation"
  | "necromancer"
  | "search_item"
  | "search_aaahh"
  | "combat_dice"
  | "armor_roll";

function UiKitPreviewApp() {
  const [activeEvent, setActiveEvent] = useState<ActiveEventId>("spawn_normal");
  const [eventRunKey, setEventRunKey] = useState(1);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [xp, setXp] = useState(11);
  const [armorRolls, setArmorRolls] = useState<readonly number[]>([5, 2]);
  const [shieldUsed, setShieldUsed] = useState(false);

  const triggerEvent = (id: ActiveEventId) => {
    setActiveEvent(id);
    setEventRunKey((k) => k + 1);
    if (id === "armor_roll") {
      setArmorRolls([5, 2]);
      setShieldUsed(false);
    }
  };

  return (
    <div
      style={{
        maxWidth: 1220,
        margin: "0 auto",
        padding: "24px 20px 64px",
        display: "flex",
        flexDirection: "column",
        gap: 22,
      }}
    >
      {/* Header */}
      <OrnateFrame variant="bronze" padding="md" glow>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <Castle size={28} color="#f5d996" />
            <div>
              <h1
                style={{
                  margin: 0,
                  fontFamily: "Georgia, serif",
                  fontSize: "1.35rem",
                  color: "#f5d996",
                }}
              >
                Vigília de Cinzas · Kit UI Medieval Sombrio
              </h1>
              <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "#b6a68d" }}>
                Molduras 9-slice SVG · Texturas tileable (obsidiana e pergaminho) · Botões, Dialogs,
                Popovers e 8 Overlays Animados
              </p>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <DangerBadge
              level={xp >= 43 ? "red" : xp >= 19 ? "orange" : xp >= 7 ? "yellow" : "blue"}
              round={4}
            />
            <OrnateButton
              variant="primary"
              size="sm"
              icon={<Settings size={14} />}
              onClick={() => {
                setIsDialogOpen(true);
              }}
            >
              Abrir Dialog
            </OrnateButton>
          </div>
        </div>
      </OrnateFrame>

      {/* Interactive 8-State Event Arena */}
      <OrnateFrame variant="bronze" padding="lg">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 14,
          }}
        >
          <h2
            style={{
              margin: 0,
              fontFamily: "Georgia, serif",
              fontSize: "1.05rem",
              color: "#f5d996",
            }}
          >
            Laboratório dos 8 Estados Animados (Clique para disparar)
          </h2>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <OrnateButton
              size="sm"
              active={activeEvent === "spawn_normal"}
              onClick={() => {
                triggerEvent("spawn_normal");
              }}
            >
              1. Spawn Normal
            </OrnateButton>
            <OrnateButton
              size="sm"
              variant="danger"
              active={activeEvent === "double_spawn"}
              onClick={() => {
                triggerEvent("double_spawn");
              }}
            >
              2. Double Spawn ×2
            </OrnateButton>
            <OrnateButton
              size="sm"
              variant="danger"
              active={activeEvent === "extra_activation"}
              onClick={() => {
                triggerEvent("extra_activation");
              }}
            >
              3. Ativação Extra
            </OrnateButton>
            <OrnateButton
              size="sm"
              variant="arcane"
              active={activeEvent === "necromancer"}
              onClick={() => {
                triggerEvent("necromancer");
              }}
            >
              4. Necromante
            </OrnateButton>
            <OrnateButton
              size="sm"
              variant="primary"
              active={activeEvent === "search_item"}
              onClick={() => {
                triggerEvent("search_item");
              }}
            >
              5. Busca: Besta
            </OrnateButton>
            <OrnateButton
              size="sm"
              variant="danger"
              active={activeEvent === "search_aaahh"}
              onClick={() => {
                triggerEvent("search_aaahh");
              }}
            >
              6. Busca: Aaahh!!
            </OrnateButton>
            <OrnateButton
              size="sm"
              active={activeEvent === "combat_dice"}
              onClick={() => {
                triggerEvent("combat_dice");
              }}
            >
              7. Dados de Combate
            </OrnateButton>
            <OrnateButton
              size="sm"
              variant="shield"
              active={activeEvent === "armor_roll"}
              onClick={() => {
                triggerEvent("armor_roll");
              }}
            >
              8. Armadura / Escudo
            </OrnateButton>
          </div>
        </div>

        <div
          key={`${activeEvent}-${eventRunKey}`}
          style={{
            minHeight: 280,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
            borderRadius: 8,
            background:
              "radial-gradient(circle at 50% 45%, rgba(42, 33, 24, 0.72), rgba(10, 8, 6, 0.92))",
            border: "1px solid rgba(214, 168, 83, 0.2)",
          }}
        >
          {activeEvent === "spawn_normal" ? (
            <SpawnCardOverlay
              activeLevel="yellow"
              zoneLabel="Portal Noroeste (t0:nw)"
              cards={[
                {
                  cardCode: "#14",
                  rows: {
                    blue: "1 Walker",
                    yellow: "2 Runners",
                    orange: "3 Walkers",
                    red: "2 Fatties",
                  },
                },
              ]}
              onContinue={() => {
                triggerEvent("double_spawn");
              }}
            />
          ) : null}

          {activeEvent === "double_spawn" ? (
            <SpawnCardOverlay
              activeLevel="yellow"
              zoneLabel="Portal Nordeste (t1:ne)"
              multiplier={2}
              cards={[
                {
                  cardCode: "#22",
                  rows: {
                    blue: "1 Walker",
                    yellow: "2 Walkers",
                    orange: "1 Fatty",
                    red: "4 Walkers",
                  },
                },
                {
                  cardCode: "#31",
                  rows: {
                    blue: "Nenhum",
                    yellow: "1 Runner",
                    orange: "2 Runners",
                    red: "1 Abominação",
                  },
                },
              ]}
              onContinue={() => {
                triggerEvent("extra_activation");
              }}
            />
          ) : null}

          {activeEvent === "extra_activation" ? (
            <ExtraActivationBanner
              zombieTypeLabel="Walkers"
              onDismiss={() => {
                triggerEvent("necromancer");
              }}
            />
          ) : null}

          {activeEvent === "necromancer" ? (
            <NecromancerSpawnOverlay
              zoneLabel="Portal Leste (t2:e)"
              bonusEscortText="2 Walkers + 1 Runner"
              onConfirm={() => {
                triggerEvent("search_item");
              }}
            />
          ) : null}

          {activeEvent === "search_item" ? (
            <SearchRevealOverlay
              itemName="Besta Pesada"
              categoryLabel="Arma à Distância · Mão"
              description="Disparo perfurante capaz de derrubar Fatties com um único acerto."
              stats={{ range: "1–2", dice: "2", accuracy: "4+", damage: "2" }}
              onEquipHand={() => {
                triggerEvent("search_aaahh");
              }}
              onStoreBackpack={() => {
                triggerEvent("search_aaahh");
              }}
              onDiscard={() => {
                triggerEvent("search_aaahh");
              }}
            />
          ) : null}

          {activeEvent === "search_aaahh" ? (
            <SearchRevealOverlay
              itemName="AAAHH!!"
              categoryLabel="Armadilha"
              isTrapAaahh
              onDiscard={() => {
                triggerEvent("combat_dice");
              }}
            />
          ) : null}

          {activeEvent === "combat_dice" ? (
            <CombatDiceOverlay
              attackerName="Clovis"
              weaponName="Espada Curta"
              accuracy={4}
              rolls={[5, 6, 2]}
              xpGained={2}
              onClose={() => {
                triggerEvent("armor_roll");
              }}
            />
          ) : null}

          {activeEvent === "armor_roll" ? (
            <ArmorRollOverlay
              survivorName="Clovis"
              armorTarget={4}
              rolls={armorRolls}
              canRerollWithShield={!shieldUsed}
              onRerollShield={() => {
                setShieldUsed(true);
                setArmorRolls([6, 4]);
              }}
              onAccept={() => {
                triggerEvent("spawn_normal");
              }}
            />
          ) : null}
        </div>
      </OrnateFrame>

      {/* Primitives Grid: Buttons, EndTurn, Popovers, Pips & Danger Track */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: 18,
        }}
      >
        {/* Buttons + End Turn */}
        <OrnateFrame variant="bronze" padding="md">
          <h3
            style={{
              margin: "0 0 12px",
              fontFamily: "Georgia, serif",
              color: "#f5d996",
              fontSize: "0.96rem",
            }}
          >
            Botões Táticos &amp; Medallion End Turn
          </h3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <OrnateButton variant="primary" icon={<Swords size={15} />} shortcut="2" apCost={1}>
              Atacar
            </OrnateButton>
            <OrnateButton icon={<Footprints size={15} />} shortcut="1" apCost={1}>
              Mover
            </OrnateButton>
            <OrnateButton icon={<Search size={15} />} shortcut="3" apCost={1}>
              Buscar
            </OrnateButton>
            <OrnateButton icon={<DoorOpen size={15} />} shortcut="4" apCost={1}>
              Porta
            </OrnateButton>
            <OrnateButton variant="danger" icon={<Skull size={15} />}>
              Perigo
            </OrnateButton>
            <OrnateButton variant="arcane" icon={<Sparkles size={15} />}>
              Magia
            </OrnateButton>
            <OrnateButton variant="shield" icon={<Shield size={15} />}>
              Escudo
            </OrnateButton>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 16 }}>
            <EndTurnButton
              label="Encerrar Turno"
              shortcutHint="E"
              pulse
              onClick={() => {
                triggerEvent("spawn_normal");
              }}
            />
            <div style={{ fontSize: "0.78rem", color: "#b6a68d", lineHeight: 1.45 }}>
              Botão circular dourado com emblema SVG dedicado e pulso automático quando as ações
              chegam a zero.
            </div>
          </div>
        </OrnateFrame>

        {/* Pips & Danger Track */}
        <OrnateFrame variant="parchment" padding="md">
          <h3
            style={{
              margin: "0 0 12px",
              fontFamily: "Georgia, serif",
              color: "#f5d996",
              fontSize: "0.96rem",
            }}
          >
            Indicadores Black Plague (Vida 3, PA e Trilha 0–43)
          </h3>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.8rem", color: "#d8c8ab" }}>Clovis · 3/3 Vida</span>
              <HealthPips current={3} max={3} />
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.8rem", color: "#d8c8ab" }}>Nelly · 2/3 Vida</span>
              <HealthPips current={2} max={3} />
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <span style={{ fontSize: "0.8rem", color: "#d8c8ab" }}>Ações Restantes (2/4 PA)</span>
              <ActionPips remaining={2} max={4} />
            </div>

            <DangerTrackBar xp={xp} />

            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[3, 11, 24, 43].map((val) => (
                <OrnateButton
                  key={val}
                  size="sm"
                  variant="ghost"
                  active={xp === val}
                  onClick={() => {
                    setXp(val);
                  }}
                >
                  {val} XP
                </OrnateButton>
              ))}
            </div>
          </div>
        </OrnateFrame>

        {/* Popovers: Skills Tooltip + Backpack Drawer */}
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <OrnatePopover title="Clovis — Habilidades" badge="Hover">
            <ul
              style={{
                margin: 0,
                paddingLeft: 16,
                fontSize: "0.78rem",
                lineHeight: 1.65,
                color: "#eadcc3",
              }}
            >
              <li>
                <strong style={{ color: "#60a5fa" }}>Azul:</strong> +1 dado: Combate Corpo a Corpo
              </li>
              <li>
                <strong style={{ color: "#facc15" }}>Amarelo:</strong> +1 Ação por turno
              </li>
              <li>
                <strong style={{ color: "#fb923c" }}>Laranja:</strong> +1 Ação Corpo a Corpo
                gratuita
              </li>
              <li>
                <strong style={{ color: "#f87171" }}>Vermelho:</strong> Mestre da Espada
              </li>
            </ul>
          </OrnatePopover>

          <OrnatePopover title="Mochila" badge="2 / 5" variant="bronze">
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              <div
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: "rgba(12,9,6,0.75)",
                  border: "1px solid rgba(214,168,83,0.35)",
                  textAlign: "center",
                  fontSize: "0.74rem",
                }}
              >
                <Flame size={16} color="#fb923c" />
                <div>Tocha</div>
              </div>
              <div
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: "rgba(12,9,6,0.75)",
                  border: "1px solid rgba(214,168,83,0.35)",
                  textAlign: "center",
                  fontSize: "0.74rem",
                }}
              >
                <Dices size={16} color="#f5d996" />
                <div>Besta</div>
              </div>
              <div
                style={{
                  padding: 8,
                  borderRadius: 6,
                  background: "rgba(12,9,6,0.45)",
                  border: "1px dashed rgba(214,168,83,0.22)",
                  textAlign: "center",
                  fontSize: "0.72rem",
                  color: "#8f806b",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                Vazio
              </div>
            </div>
          </OrnatePopover>
        </div>
      </div>

      {/* Ornate Dialog Demo */}
      <OrnateDialog
        isOpen={isDialogOpen}
        title="Confirmar Ação Tática"
        subtitle="Exemplo de Dialog 9-slice reutilizável para menus, troca de itens e configurações"
        icon={<Backpack size={18} color="#f5d996" />}
        onClose={() => {
          setIsDialogOpen(false);
        }}
        footer={
          <>
            <OrnateButton
              variant="ghost"
              size="sm"
              onClick={() => {
                setIsDialogOpen(false);
              }}
            >
              Cancelar
            </OrnateButton>
            <OrnateButton
              variant="primary"
              size="sm"
              onClick={() => {
                setIsDialogOpen(false);
              }}
            >
              Confirmar
            </OrnateButton>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: "0.84rem", lineHeight: 1.55, color: "#e6d8be" }}>
          Todos os containers, molduras 9-slice, texturas de pergaminho/obsidiana e botões estão
          isolados em <code>apps/web/src/visual/ui/</code> e prontos para uso em qualquer tela do
          jogo.
        </p>
      </OrnateDialog>
    </div>
  );
}

createRoot(document.querySelector("#root")!).render(<UiKitPreviewApp />);
