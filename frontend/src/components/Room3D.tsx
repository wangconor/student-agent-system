import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { AGENTS, AGENT_ORDER } from "../agents";
import { lampLabel } from "./Lamp";
import { useStore } from "../store";
import { ApprovalCard } from "./ApprovalCard";
import { InputCard } from "./InputCard";
import { GradeAttention } from "./GradeAttention";
import { TicketItem } from "./TicketItem";
import { RedPenPanel } from "./RedPenPanel";
import { WrenchPanel } from "./WrenchPanel";
import { shortTime } from "../ticketView";
import type { AgentKey, CalEvent, LampColor, Lamps } from "../types";

// The 3D room is the office itself: the same zustand store drives it as the 2D
// floorplan. Clicking a desk opens that agent's tickets in a speech bubble; the
// notification station shows pending approvals/questions — no feature lives only here.

const LAMP_HEX: Record<LampColor, string> = {
  idle: "#b7aa8f",
  blue: "#9bc2b7",
  amber: "#d6b66f",
  red: "#c95632",
};
// Distinct shirt color per agent so the little low-poly folks read apart.
const AGENT_COLOR: Record<AgentKey, string> = {
  dispatch: "#51458f",
  ops: "#2f7f70",
  scout: "#456f91",
  chalk: "#d6a737",
  redpen: "#c95632",
  wrench: "#c46a2f",
  stacks: "#638f79",
};
const SPACING = 3.4;

function deskPos(key: AgentKey): [number, number, number] {
  const m = AGENTS[key];
  return [(m.col - 2) * SPACING, 0, (m.row - 2) * SPACING];
}

/** Desk lamp bulb: pulses while the agent is "working" (blue), lit via a point light. */
function Lamp({ color }: { color: LampColor }) {
  const bulb = useRef<THREE.MeshStandardMaterial>(null);
  const light = useRef<THREE.PointLight>(null);
  const hex = LAMP_HEX[color];
  const active = color !== "idle";
  useFrame((state) => {
    if (color !== "blue") return;
    const p = 0.6 + 0.4 * (Math.sin(state.clock.elapsedTime * 3) * 0.5 + 0.5);
    if (bulb.current) bulb.current.emissiveIntensity = 1.2 * p;
    if (light.current) light.current.intensity = 1.4 * p;
  });
  return (
    <group>
      <mesh position={[0, 0.16, 0]}>
        <sphereGeometry args={[0.09, 18, 18]} />
        <meshStandardMaterial
          ref={bulb}
          color={hex}
          emissive={hex}
          emissiveIntensity={active ? 1.4 : 0.15}
        />
      </mesh>
      {active && <pointLight ref={light} color={hex} intensity={1.2} distance={2.6} position={[0, 0.2, 0]} />}
    </group>
  );
}

/** Low-poly agent character (flat-shaded torso + head + arms). Idles with a slow
 * bob; leans/sways faster while "working" (blue lamp). No external assets. */
function Agent3D({ agentKey, working }: { agentKey: AgentKey; working: boolean }) {
  const bob = useRef<THREE.Group>(null);
  const shirt = AGENT_COLOR[agentKey];
  useFrame((s) => {
    if (!bob.current) return;
    const t = s.clock.elapsedTime;
    bob.current.position.y = working ? Math.sin(t * 5) * 0.03 : Math.sin(t * 1.4) * 0.013;
    bob.current.rotation.z = working ? Math.sin(t * 2.5) * 0.08 : 0;
  });
  return (
    <group ref={bob}>
      {/* torso */}
      <mesh castShadow position={[0, 0.21, 0]}>
        <cylinderGeometry args={[0.15, 0.21, 0.42, 6]} />
        <meshStandardMaterial color={shirt} flatShading />
      </mesh>
      {/* head */}
      <mesh castShadow position={[0, 0.57, 0]}>
        <icosahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial color="#f1c9a5" flatShading />
      </mesh>
      {/* arms */}
      <mesh position={[-0.19, 0.24, 0]} rotation={[0, 0, 0.5]}>
        <cylinderGeometry args={[0.045, 0.045, 0.34, 5]} />
        <meshStandardMaterial color={shirt} flatShading />
      </mesh>
      <mesh position={[0.19, 0.24, 0]} rotation={[0, 0, -0.5]}>
        <cylinderGeometry args={[0.045, 0.045, 0.34, 5]} />
        <meshStandardMaterial color={shirt} flatShading />
      </mesh>
    </group>
  );
}

function Workstation({ agentKey }: { agentKey: AgentKey }) {
  const meta = AGENTS[agentKey];
  const color = useStore((s) => s.lamps[agentKey] ?? "idle");
  const selected = useStore((s) => s.selected === agentKey);
  const select = useStore((s) => s.select);
  const [x, , z] = deskPos(agentKey);
  const isDispatch = agentKey === "dispatch";
  // Face the room center (chair/monitor point inward).
  const rotY = isDispatch ? 0 : Math.atan2(-x, -z);
  const accent = isDispatch ? "#2b2418" : "#9bc2b7";

  const onOver = (e: THREE.Event) => {
    (e as unknown as { stopPropagation: () => void }).stopPropagation();
    document.body.style.cursor = "pointer";
  };
  const onOut = () => {
    document.body.style.cursor = "default";
  };

  return (
    <group position={[x, 0, z]} rotation={[0, rotY, 0]}>
      {/* selection ring on the floor */}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[1.35, 1.55, 40]} />
          <meshBasicMaterial color={accent} transparent opacity={0.7} />
        </mesh>
      )}

      <group
        onClick={(e) => {
          e.stopPropagation();
          select(agentKey);
        }}
        onPointerOver={onOver}
        onPointerOut={onOut}
      >
        {isDispatch ? (
          <>
            {/* central round table + inbox tray */}
            <mesh position={[0, 0.55, 0]}>
              <cylinderGeometry args={[1.0, 1.05, 0.14, 32]} />
              <meshStandardMaterial color="#3326b8" />
            </mesh>
            <mesh position={[0, 0.28, 0]}>
              <cylinderGeometry args={[0.18, 0.24, 0.55, 20]} />
              <meshStandardMaterial color="#2a218d" />
            </mesh>
            <RoundedBox args={[0.5, 0.1, 0.36]} radius={0.03} position={[0, 0.66, 0]}>
              <meshStandardMaterial color="#9a92e8" />
            </RoundedBox>
            {/* Dispatch sits on a stool by the table */}
            <mesh position={[0, 0.25, 1.35]}>
              <cylinderGeometry args={[0.2, 0.22, 0.5, 14]} />
              <meshStandardMaterial color="#2a218d" flatShading />
            </mesh>
            <group position={[0, 0.5, 1.35]}>
              <Agent3D agentKey="dispatch" working={color === "blue"} />
            </group>
          </>
        ) : (
          <>
            {/* desk top + two side panels */}
            <RoundedBox args={[1.5, 0.08, 0.8]} radius={0.02} position={[0, 0.75, 0]}>
              <meshStandardMaterial color="#7a5834" />
            </RoundedBox>
            <mesh position={[-0.66, 0.37, 0]}>
              <boxGeometry args={[0.06, 0.74, 0.72]} />
              <meshStandardMaterial color="#4a321d" />
            </mesh>
            <mesh position={[0.66, 0.37, 0]}>
              <boxGeometry args={[0.06, 0.74, 0.72]} />
              <meshStandardMaterial color="#4a321d" />
            </mesh>
            {/* monitor facing the chair (+z) */}
            <mesh position={[0, 1.02, -0.18]}>
              <boxGeometry args={[0.62, 0.4, 0.05]} />
              <meshStandardMaterial color="#0f172a" emissive={accent} emissiveIntensity={color === "blue" ? 0.5 : 0.12} />
            </mesh>
            <mesh position={[0, 0.83, -0.18]}>
              <boxGeometry args={[0.1, 0.12, 0.05]} />
              <meshStandardMaterial color="#1e293b" />
            </mesh>
            {/* chair */}
            <group position={[0, 0, 0.7]}>
              <RoundedBox args={[0.5, 0.08, 0.5]} radius={0.03} position={[0, 0.46, 0]}>
                <meshStandardMaterial color="#475569" />
              </RoundedBox>
              <RoundedBox args={[0.5, 0.5, 0.08]} radius={0.03} position={[0, 0.72, 0.24]}>
                <meshStandardMaterial color="#334155" />
              </RoundedBox>
              <mesh position={[0, 0.23, 0]}>
                <cylinderGeometry args={[0.05, 0.05, 0.46, 12]} />
                <meshStandardMaterial color="#1e293b" />
              </mesh>
            </group>
            {/* desk lamp arm holding the status bulb */}
            <mesh position={[0.5, 0.9, 0.05]}>
              <cylinderGeometry args={[0.02, 0.02, 0.3, 8]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
            <group position={[0.5, 1.05, 0.05]}>
              <Lamp color={color} />
            </group>
            {/* the agent, sitting at the desk */}
            <group position={[0, 0.48, 0.6]}>
              <Agent3D agentKey={agentKey} working={color === "blue"} />
            </group>
          </>
        )}
      </group>

      {/* name + status chip (2D overlay anchored in 3D) */}
      <Html position={[0, isDispatch ? 1.35 : 1.75, 0]} center distanceFactor={11} rotation={[0, -rotY, 0]} zIndexRange={[50, 0]}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            padding: "5px 10px",
            borderRadius: 7,
            background: isDispatch ? "rgba(33,23,17,0.92)" : "rgba(255,250,240,0.94)",
            color: isDispatch ? "#fff4e2" : "#211711",
            fontFamily: "'IBM Plex Mono','JetBrains Mono','SFMono-Regular',Consolas,monospace",
            fontSize: 11,
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            whiteSpace: "nowrap",
            pointerEvents: "none",
            boxShadow: "0 3px 9px rgba(78,55,31,0.22)",
            border: isDispatch ? "1px solid rgba(214,182,111,0.55)" : "1px solid rgba(232,207,170,0.95)",
          }}
        >
          <span style={{ width: 8, height: 8, borderRadius: 99, background: LAMP_HEX[color] }} />
          {meta.name}
          {color !== "idle" && (
            <span style={{ fontSize: 10, fontWeight: 600, color: isDispatch ? "#d6b66f" : "#9a8063", textTransform: "lowercase" }}>
              - {lampLabel(color)}
            </span>
          )}
        </div>
      </Html>
    </group>
  );
}

/** A small potted plant — office warmth in the back corners. */
function Plant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.16, 0]}>
        <cylinderGeometry args={[0.18, 0.24, 0.32, 12]} />
        <meshStandardMaterial color="#b45309" />
      </mesh>
      <mesh position={[0, 0.62, 0]}>
        <coneGeometry args={[0.32, 0.9, 8]} />
        <meshStandardMaterial color="#166534" flatShading />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <coneGeometry args={[0.22, 0.6, 8]} />
        <meshStandardMaterial color="#15803d" flatShading />
      </mesh>
    </group>
  );
}

function RoomShell() {
  return (
    <group>
      {/* light wood floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[13, 13]} />
        <meshStandardMaterial color="#d6c397" roughness={0.9} />
      </mesh>
      <gridHelper args={[13, 8, "#c7ae7f", "#d8c89f"]} position={[0, 0.01, 0]} />
      {/* a soft area rug grounding the central table */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <circleGeometry args={[2.4, 48]} />
        <meshStandardMaterial color="#c3c7bf" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[2.15, 2.4, 48]} />
        <meshStandardMaterial color="#9a92e8" transparent opacity={0.38} />
      </mesh>
      {/* two cool grey walls forming a corner */}
      <mesh position={[0, 2, -6.5]} receiveShadow>
        <boxGeometry args={[13, 4, 0.2]} />
        <meshStandardMaterial color="#c9c9c4" roughness={0.95} />
      </mesh>
      <mesh position={[-6.5, 2, 0]} receiveShadow>
        <boxGeometry args={[0.2, 4, 13]} />
        <meshStandardMaterial color="#bfbfba" roughness={0.95} />
      </mesh>
      {/* baseboards for a finished, minimalist look */}
      <mesh position={[0, 0.12, -6.38]}>
        <boxGeometry args={[13, 0.24, 0.06]} />
        <meshStandardMaterial color="#b5b7b2" />
      </mesh>
      <mesh position={[-6.38, 0.12, 0]}>
        <boxGeometry args={[0.06, 0.24, 13]} />
        <meshStandardMaterial color="#aeb1ad" />
      </mesh>
      <Plant position={[-5.7, 0, -5.7]} />
      <Plant position={[5.7, 0, 5.2]} />
    </group>
  );
}

/** Draw the calendar onto an offscreen canvas so we can paint it as a texture
 * directly on the board plane — the events live ON the wall (part of the mesh),
 * which renders reliably (no drei transform/scale guessing). */
function buildCalendarTexture(events: CalEvent[]): THREE.CanvasTexture {
  const W = 512;
  const H = 306;
  const cvs = document.createElement("canvas");
  cvs.width = W;
  cvs.height = H;
  const ctx = cvs.getContext("2d")!;
  const sans = "'IBM Plex Mono','JetBrains Mono','SFMono-Regular',Consolas,monospace";

  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(0, 0, W, H);

  // green header (Ops color)
  ctx.fillStyle = "#2f7f70";
  ctx.fillRect(0, 0, W, 52);
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "left";
  ctx.font = `800 24px ${sans}`;
  ctx.fillText("OPS · CALENDAR", 22, 27);
  ctx.fillStyle = "rgba(255,250,240,0.9)";
  ctx.font = `700 14px ${sans}`;
  ctx.textAlign = "right";
  ctx.fillText("NEXT 3 WEEKS", W - 22, 27);
  ctx.textAlign = "left";

  const shown = events.slice(0, 5);
  if (shown.length === 0) {
    ctx.fillStyle = "#b7aa8f";
    ctx.font = `20px ${sans}`;
    ctx.textAlign = "center";
    ctx.fillText("No events scheduled", W / 2, H / 2 + 18);
    ctx.textAlign = "left";
  } else {
    let y = 84;
    const rowH = 42;
    for (const e of shown) {
      ctx.fillStyle = "#9bc2b7";
      ctx.beginPath();
      ctx.arc(30, y, 5, 0, Math.PI * 2);
      ctx.fill();

      // title (ellipsize to fit)
      ctx.fillStyle = "#211711";
      ctx.font = `700 20px ${sans}`;
      const full = e.title || "Untitled event";
      let title = full;
      while (title.length > 4 && ctx.measureText(title + "…").width > W - 100) title = title.slice(0, -1);
      ctx.fillText(title === full ? full : title + "…", 48, y - 3);

      ctx.fillStyle = "#9a8063";
      ctx.font = `15px ${sans}`;
      ctx.fillText(e.start ? shortTime(e.start) : "", 48, y + 15);

      ctx.strokeStyle = "#ead6b5";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(22, y + 29);
      ctx.lineTo(W - 22, y + 29);
      ctx.stroke();
      y += rowH;
    }
    if (events.length > shown.length) {
      ctx.fillStyle = "#9a8063";
      ctx.font = `15px ${sans}`;
      ctx.fillText(`+${events.length - shown.length} more`, 48, y + 6);
    }
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Ops is the planner — a whiteboard on the back wall behind the Ops desk that
 * shows the real upcoming Google Calendar events (read-only, via /calendar/events). */
function PlanningBoard() {
  const events = useStore((s) => s.calendar);
  const setCalendarOpen = useStore((s) => s.setCalendarOpen);
  // Rebuild the texture only when the events' content actually changes (the poll
  // hands back a fresh array each tick, so key off a content signature, not identity).
  const sig = events.map((e) => `${e.id}:${e.start}:${e.title}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tex = useMemo(() => buildCalendarTexture(events), [sig]);
  useEffect(() => () => tex.dispose(), [tex]);

  // Centered on the back wall behind Ops (col 3, row 1 → x ≈ 3.4).
  return (
    <group position={[3.4, 2.4, -6.34]}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          setCalendarOpen(true);
        }}
        onPointerOver={(e) => {
          (e as unknown as { stopPropagation: () => void }).stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          document.body.style.cursor = "default";
        }}
      >
        {/* aluminum frame */}
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[3.5, 2.15, 0.08]} />
          <meshStandardMaterial color="#3c4652" metalness={0.25} roughness={0.65} />
        </mesh>
        {/* the calendar, painted onto the board surface (flush on the wall) */}
        <mesh position={[0, 0, 0.02]}>
          <planeGeometry args={[3.34, 1.99]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      </group>
      {/* affordance: this board opens the full Google Calendar */}
      <Html position={[0, -1.28, 0.05]} center distanceFactor={11} zIndexRange={[40, 0]}>
        <div
          style={{
            padding: "2px 9px",
            borderRadius: 999,
            background: "rgba(255,250,240,0.94)",
            color: "#6f553a",
            fontFamily: "'IBM Plex Mono','JetBrains Mono','SFMono-Regular',Consolas,monospace",
            fontSize: 11,
            fontWeight: 700,
            whiteSpace: "nowrap",
            pointerEvents: "none",
            border: "1px solid rgba(232,207,170,0.95)",
            boxShadow: "0 3px 9px rgba(78,55,31,0.18)",
          }}
        >
          click to open Google Calendar ↗
        </div>
      </Html>
    </group>
  );
}

const HOME_POS: [number, number, number] = [8.5, 7, 8.5];
const HOME_TARGET: [number, number, number] = [0, 0.7, 0];
// Keep the orbit centre inside the room so panning can't drift into the void.
const TARGET_MIN = new THREE.Vector3(-4.5, 0, -4.5);
const TARGET_MAX = new THREE.Vector3(4.5, 3, 4.5);

/** Camera rig: eases the view when a desk is selected (recenters + dollies in for a
 * focused zoom), snaps home on reset (double-click empty space), and clamps panning.
 * Any user interaction cancels an in-progress ease so it never fights the mouse. */
function Rig({ controls }: { controls: React.MutableRefObject<any> }) {
  const selected = useStore((s) => s.selected);
  const resetSignal = useStore((s) => s.resetSignal);
  const { camera } = useThree();
  const targetGoal = useRef(new THREE.Vector3(...HOME_TARGET));
  const posGoal = useRef(new THREE.Vector3(...HOME_POS));
  const animating = useRef(0);

  useEffect(() => {
    if (selected) {
      const [x, , z] = deskPos(selected);
      // Look well ABOVE the agent so it sits low on screen — this leaves the whole
      // upper area free for the (tall) speech bubble/panel so it never clips the top.
      targetGoal.current.set(x, 2.7, z);
      // Gentle dolly-in for a focused framing (not so close that the bubble overflows).
      posGoal.current.set(x + 6, 6.3, z + 6);
    } else {
      targetGoal.current.set(...HOME_TARGET);
      posGoal.current.set(...HOME_POS);
    }
    animating.current = 1;
  }, [selected]);

  useEffect(() => {
    if (resetSignal === 0) return; // ignore the initial value
    targetGoal.current.set(...HOME_TARGET);
    posGoal.current.set(...HOME_POS);
    animating.current = 1;
  }, [resetSignal]);

  // cancel the auto-ease the moment the user grabs the controls
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const cancel = () => (animating.current = 0);
    c.addEventListener("start", cancel);
    return () => c.removeEventListener("start", cancel);
  }, [controls]);

  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    if (animating.current) {
      c.target.lerp(targetGoal.current, 0.08);
      camera.position.lerp(posGoal.current, 0.08);
      if (
        c.target.distanceTo(targetGoal.current) < 0.02 &&
        camera.position.distanceTo(posGoal.current) < 0.02
      ) {
        animating.current = 0;
      }
      c.update();
    }
    c.target.clamp(TARGET_MIN, TARGET_MAX);
  });
  return null;
}

/** A bright, evenly-lit office — always well lit (offices have ceiling lighting), with
 * only a subtle warm/cool tint by time of day. No more near-black night mode. */
function OfficeLights() {
  const warm = useMemo(() => {
    const hour = new Date().getHours();
    return hour < 7 || hour >= 18; // evenings feel a touch warmer
  }, []);
  return (
    <>
      {/* soft sky/ground ambient for a natural interior */}
      <hemisphereLight args={["#fffaf0", "#d3bd91", 0.95]} />
      <ambientLight intensity={0.54} color={warm ? "#fff0d8" : "#fffaf0"} />
      {/* key light (window/ceiling) */}
      <directionalLight
        position={[6, 11, 5]}
        intensity={0.9}
        color={warm ? "#ffe1bd" : "#fff5e8"}
        castShadow
      />
      {/* cool fill from the opposite side to lift the shadows */}
      <directionalLight position={[-7, 8, -3]} intensity={0.28} color="#edf3f4" />
      {/* warm ceiling bounce */}
      <pointLight position={[0, 5.5, 0]} intensity={0.38} color="#fff0d5" distance={24} />
    </>
  );
}

/** A paper airplane arcing from Dispatch's table to a desk, then removed. */
function Plane({ target, onDone }: { target: [number, number, number]; onDone: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const start = useMemo(() => new THREE.Vector3(0, 0.95, 0), []);
  const end = useMemo(() => new THREE.Vector3(target[0], 1.7, target[2]), [target]);
  const t0 = useRef<number | null>(null);
  useFrame((s) => {
    if (t0.current === null) t0.current = s.clock.elapsedTime;
    const p = Math.min((s.clock.elapsedTime - t0.current) / 1.5, 1);
    const g = ref.current;
    if (!g) return;
    const pos = start.clone().lerp(end, p);
    pos.y += Math.sin(p * Math.PI) * 1.1; // arc up mid-flight
    g.position.copy(pos);
    const dir = end.clone().sub(start).setY(0).normalize();
    g.rotation.y = Math.atan2(dir.x, dir.z);
    g.rotation.x = -0.25;
    if (p >= 1) onDone();
  });
  return (
    <group ref={ref}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.11, 0.34, 4]} />
        <meshStandardMaterial color="#e2e8f0" flatShading />
      </mesh>
    </group>
  );
}

/** Fires a plane from Dispatch to a desk whenever an agent goes idle → active
 * (a ticket was just dispatched to it) — the design's "orchestration made visible". */
function DispatchPlanes() {
  const lamps = useStore((s) => s.lamps);
  const prev = useRef<Lamps | null>(null);
  const [planes, setPlanes] = useState<{ id: number; target: [number, number, number] }[]>([]);
  const nextId = useRef(0);
  useEffect(() => {
    const before = prev.current;
    if (before) {
      (Object.keys(lamps) as AgentKey[]).forEach((k) => {
        if (k === "dispatch") return;
        if (before[k] === "idle" && lamps[k] !== "idle") {
          const id = nextId.current++;
          setPlanes((arr) => [...arr, { id, target: deskPos(k) }]);
        }
      });
    }
    prev.current = { ...lamps };
  }, [lamps]);
  return (
    <>
      {planes.map((pl) => (
        <Plane
          key={pl.id}
          target={pl.target}
          onDone={() => setPlanes((arr) => arr.filter((x) => x.id !== pl.id))}
        />
      ))}
    </>
  );
}

/** A floating card anchored above a point in the scene. Its bottom-center points at
 * the anchor (a little tail), so it reads as a speech bubble / sign over the prop. */
function FloatingCard({
  position,
  width = 320,
  tail = "#ffffffee",
  zIndexRange,
  children,
}: {
  position: [number, number, number];
  width?: number;
  tail?: string;
  zIndexRange?: [number, number];
  children: React.ReactNode;
}) {
  return (
    <Html position={position} zIndexRange={zIndexRange} style={{ pointerEvents: "none" }}>
      <div style={{ pointerEvents: "none" }}>
        <div
          style={{ transform: "translate(-50%, -100%)", width, pointerEvents: "auto" }}
          className="relative"
          // Keep wheel/drag inside the card from reaching OrbitControls (which would
          // zoom/rotate the room). Now scrolling over a box scrolls the box.
          onWheel={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {children}
          {/* tail pointing down toward the anchor */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "100%",
              transform: "translateX(-50%)",
              width: 0,
              height: 0,
              borderLeft: "9px solid transparent",
              borderRight: "9px solid transparent",
              borderTop: `10px solid ${tail}`,
            }}
          />
        </div>
      </div>
    </Html>
  );
}

/** Clicking a desk opens the agent's tickets here (replaces the old side panel).
 * Red Pen / Wrench also get their input form so those flows still work in the room. */
function SpeechBubble() {
  const selected = useStore((s) => s.selected);
  const tickets = useStore((s) => s.tickets);
  const color = useStore((s) => (selected ? s.lamps[selected] ?? "idle" : "idle"));
  const select = useStore((s) => s.select);
  if (!selected) return null;
  const meta = AGENTS[selected];
  const isDispatch = selected === "dispatch";
  const mine = [...tickets]
    .filter((t) => t.assigned_to === selected)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 8);
  const [x, , z] = deskPos(selected);

  return (
    <FloatingCard position={[x, isDispatch ? 1.55 : 1.95, z]} width={300} zIndexRange={[400, 300]}>
      <div className="flex max-h-[42vh] w-full flex-col overflow-hidden rounded-xl border border-[#e8cfaa] bg-[#fffaf0] shadow-[0_22px_55px_rgba(78,55,31,0.22)]">
        <div className="flex shrink-0 items-center gap-2 border-b border-[#ead6b5] px-3 py-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: LAMP_HEX[color] }} />
          <div className="min-w-0">
            <div className="text-sm font-bold uppercase tracking-[0.12em] leading-tight text-[#211711]">{meta.name}</div>
            <div className="text-[11px] leading-tight text-[#9a8063]">
              {meta.role}
              {color !== "idle" && <span className="text-[#b99b72]"> - {lampLabel(color)}</span>}
            </div>
          </div>
          <button
            onClick={() => select(null)}
            className="ml-auto rounded-md px-1.5 text-[#b99b72] transition hover:bg-[#f5ead8] hover:text-[#211711]"
            title="Close"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
          {selected === "redpen" && <RedPenPanel embedded />}
          {selected === "wrench" && <WrenchPanel embedded />}
          {mine.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#d7ae78] p-3 text-center text-xs text-[#9a8063]">
              No tickets yet for {meta.name}. Ask something in the bar below.
            </p>
          ) : (
            mine.map((t) => <TicketItem key={t.id} ticket={t} />)
          )}
        </div>
      </div>
    </FloatingCard>
  );
}

/** The notification station: a glowing desk by the door plus a floating box that
 * shows pending approvals / questions / grades so they're always visible. */
function NotificationStation() {
  const approvals = useStore((s) => s.tickets.filter((t) => t.status === "needs_approval"));
  const questions = useStore((s) => s.tickets.filter((t) => t.status === "needs_input"));
  const attention = useStore((s) => s.attention);
  const count = approvals.length + questions.length;
  const total = count + attention.length;
  const cards = Math.min(count, 5);

  return (
    <group position={[0, 0, 5.9]}>
      {/* the inbox desk stands out against the light floor */}
      <RoundedBox args={[1.6, 0.12, 0.66]} radius={0.03} position={[0, 0.74, 0]}>
        <meshStandardMaterial color="#5c58d6" emissive="#5c58d6" emissiveIntensity={0.12} />
      </RoundedBox>
      <mesh position={[-0.72, 0.36, 0]}>
        <boxGeometry args={[0.09, 0.72, 0.58]} />
        <meshStandardMaterial color="#514bd0" />
      </mesh>
      <mesh position={[0.72, 0.36, 0]}>
        <boxGeometry args={[0.09, 0.72, 0.58]} />
        <meshStandardMaterial color="#514bd0" />
      </mesh>
      {/* inbox tray lip */}
      <mesh position={[0, 0.81, 0.24]}>
        <boxGeometry args={[1.5, 0.04, 0.12]} />
        <meshStandardMaterial color="#d6d1ff" emissive="#afa7ff" emissiveIntensity={0.25} />
      </mesh>
      {/* a physical stack of cards = pending count */}
      {Array.from({ length: cards }).map((_, i) => (
        <mesh key={i} position={[(i - (cards - 1) / 2) * 0.2, 0.82 + i * 0.006, 0]} rotation={[-0.18, 0, (i - 2) * 0.04]}>
          <boxGeometry args={[0.3, 0.02, 0.4]} />
          <meshStandardMaterial color="#fbbf24" emissive="#fbbf24" emissiveIntensity={0.3} />
        </mesh>
      ))}
      {/* soft accent light so the station reads as "the inbox" */}
      <pointLight position={[0, 1.3, 0]} intensity={0.4} color="#9a92e8" distance={4.5} />

      {/* notification box hovering just above the desk (kept low so it doesn't clog the room) */}
      <FloatingCard position={[0, 1.42, 0]} width={300} zIndexRange={[380, 280]}>
        <div className="flex max-h-[42vh] w-full flex-col overflow-hidden rounded-xl border border-[#e8cfaa] bg-[#fffaf0] shadow-[0_22px_55px_rgba(78,55,31,0.22)]">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#ead6b5] px-3 py-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#5c58d6]">
              Notifications
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                total > 0 ? "bg-[#f8ded7] text-[#c95632]" : "bg-[#f5ead8] text-[#9a8063]"
              }`}
            >
              {total}
            </span>
          </div>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
            {total === 0 ? (
              <p className="rounded-lg border border-dashed border-[#d7ae78] p-3 text-center text-xs text-[#9a8063]">
                You're all caught up ✓
              </p>
            ) : (
              <>
                <GradeAttention />
                {approvals.map((t) => (
                  <ApprovalCard key={t.id} ticket={t} />
                ))}
                {questions.map((t) => (
                  <InputCard key={t.id} ticket={t} />
                ))}
              </>
            )}
          </div>
        </div>
      </FloatingCard>

      <Html position={[0, 0.5, 0.42]} center distanceFactor={11} zIndexRange={[40, 0]}>
        <div
          style={{
            padding: "2px 8px",
            borderRadius: 8,
            background: "rgba(92,88,214,0.86)",
            color: "#fff4e2",
            fontFamily: "'IBM Plex Mono','JetBrains Mono','SFMono-Regular',Consolas,monospace",
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: "0.08em",
            whiteSpace: "nowrap",
            pointerEvents: "none",
          }}
        >
          NOTIFICATIONS
        </div>
      </Html>
    </group>
  );
}

/** A small FDM 3D printer — black frame cube with a bed, a gantry head that slides,
 * and a little half-printed part. Sits on the maker bench. */
function Printer3D() {
  const head = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (head.current) head.current.position.x = Math.sin(s.clock.elapsedTime * 1.4) * 0.11;
  });
  const posts: [number, number][] = [
    [-0.22, -0.19],
    [0.22, -0.19],
    [-0.22, 0.19],
    [0.22, 0.19],
  ];
  return (
    <group>
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[0.52, 0.12, 0.48]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      {posts.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.42, z]}>
          <boxGeometry args={[0.03, 0.62, 0.03]} />
          <meshStandardMaterial color="#111827" />
        </mesh>
      ))}
      <mesh position={[0, 0.74, 0]}>
        <boxGeometry args={[0.5, 0.03, 0.44]} />
        <meshStandardMaterial color="#111827" />
      </mesh>
      {/* print bed */}
      <mesh position={[0, 0.17, 0]}>
        <boxGeometry args={[0.34, 0.02, 0.34]} />
        <meshStandardMaterial color="#334155" metalness={0.4} roughness={0.4} />
      </mesh>
      {/* gantry head */}
      <group ref={head} position={[0, 0.44, 0]}>
        <mesh>
          <boxGeometry args={[0.12, 0.1, 0.14]} />
          <meshStandardMaterial color="#0ea5e9" emissive="#0ea5e9" emissiveIntensity={0.35} />
        </mesh>
      </group>
      {/* a little printed part on the bed */}
      <mesh position={[0.02, 0.21, 0.01]}>
        <cylinderGeometry args={[0.05, 0.07, 0.08, 6]} />
        <meshStandardMaterial color="#14b8a6" />
      </mesh>
    </group>
  );
}

/** An articulated robotic arm (industrial orange) that idles with a slow reach. */
function RobotArm() {
  const base = useRef<THREE.Group>(null);
  const upper = useRef<THREE.Group>(null);
  const fore = useRef<THREE.Group>(null);
  useFrame((s) => {
    const t = s.clock.elapsedTime;
    if (base.current) base.current.rotation.y = Math.sin(t * 0.5) * 0.6;
    if (upper.current) upper.current.rotation.z = -0.5 + Math.sin(t * 0.7) * 0.22;
    if (fore.current) fore.current.rotation.z = 0.9 + Math.cos(t * 0.7) * 0.28;
  });
  const orange = "#f97316";
  return (
    <group ref={base}>
      {/* base + shoulder joint */}
      <mesh position={[0, 0.05, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.16, 0.1, 20]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position={[0, 0.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.08, 0.08, 0.14, 16]} />
        <meshStandardMaterial color={orange} />
      </mesh>
      {/* upper arm */}
      <group ref={upper} position={[0, 0.18, 0]}>
        <mesh position={[0, 0.19, 0]} castShadow>
          <boxGeometry args={[0.08, 0.42, 0.08]} />
          <meshStandardMaterial color={orange} />
        </mesh>
        {/* forearm + gripper */}
        <group ref={fore} position={[0, 0.4, 0]}>
          <mesh position={[0.17, 0, 0]} castShadow>
            <boxGeometry args={[0.36, 0.07, 0.07]} />
            <meshStandardMaterial color={orange} />
          </mesh>
          <group position={[0.36, 0, 0]}>
            <mesh>
              <boxGeometry args={[0.05, 0.06, 0.06]} />
              <meshStandardMaterial color="#334155" />
            </mesh>
            <mesh position={[0.05, 0.03, 0]}>
              <boxGeometry args={[0.07, 0.02, 0.02]} />
              <meshStandardMaterial color="#1f2937" />
            </mesh>
            <mesh position={[0.05, -0.03, 0]}>
              <boxGeometry args={[0.07, 0.02, 0.02]} />
              <meshStandardMaterial color="#1f2937" />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/** Maker bench along the back wall next to the calendar: pegboard + tools, a wood
 * bench on steel legs, with the 3D printer and robotic arm on top. */
function MakerBench() {
  const legs: [number, number][] = [
    [-1.2, 0.26],
    [1.2, 0.26],
    [-1.2, -0.26],
    [1.2, -0.26],
  ];
  return (
    <group position={[0.1, 0, -5.95]}>
      {/* pegboard on the wall + a few tools */}
      <mesh position={[0, 2.15, -0.34]}>
        <boxGeometry args={[2.4, 1.3, 0.04]} />
        <meshStandardMaterial color="#dfe4ea" />
      </mesh>
      <mesh position={[-0.7, 2.25, -0.31]}>
        <boxGeometry args={[0.06, 0.42, 0.03]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[-0.36, 2.3, -0.31]}>
        <boxGeometry args={[0.26, 0.06, 0.03]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0.7, 2.2, -0.31]}>
        <boxGeometry args={[0.05, 0.5, 0.03]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      {/* bench top + apron */}
      <mesh position={[0, 1.0, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.6, 0.1, 0.72]} />
        <meshStandardMaterial color="#7c5e3c" />
      </mesh>
      <mesh position={[0, 0.9, 0.31]}>
        <boxGeometry args={[2.6, 0.09, 0.06]} />
        <meshStandardMaterial color="#64748b" metalness={0.3} roughness={0.6} />
      </mesh>
      {legs.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.5, z]}>
          <boxGeometry args={[0.08, 1.0, 0.08]} />
          <meshStandardMaterial color="#475569" metalness={0.3} roughness={0.6} />
        </mesh>
      ))}
      <group position={[-0.85, 1.05, 0]}>
        <Printer3D />
      </group>
      <group position={[0.82, 1.05, 0.02]}>
        <RobotArm />
      </group>
    </group>
  );
}

/** A generic upright arcade cabinet against the left wall — lit marquee, glowing
 * screen, joystick + buttons. Pure decor. */
function ArcadeMachine() {
  const screen = useRef<THREE.MeshStandardMaterial>(null);
  useFrame((s) => {
    if (screen.current) screen.current.emissiveIntensity = 0.5 + Math.sin(s.clock.elapsedTime * 2) * 0.22;
  });
  const buttons: [number, string][] = [
    [0.04, "#22d3ee"],
    [0.15, "#fbbf24"],
    [0.26, "#a855f7"],
  ];
  return (
    <group position={[-6.0, 0, 1.6]} rotation={[0, Math.PI / 2, 0]}>
      {/* cabinet body (front face at z=0.35) */}
      <mesh position={[0, 0.9, 0]} castShadow>
        <boxGeometry args={[0.85, 1.8, 0.7]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      {/* lit marquee — a cap sitting on top of the cabinet (clear of the body/screen) */}
      <mesh position={[0, 1.92, 0.06]}>
        <boxGeometry args={[0.88, 0.22, 0.64]} />
        <meshStandardMaterial color="#f472b6" emissive="#f472b6" emissiveIntensity={0.7} />
      </mesh>
      {/* glowing screen — well below the marquee, slightly proud of the front face */}
      <mesh position={[0, 1.34, 0.37]} rotation={[-0.16, 0, 0]}>
        <boxGeometry args={[0.62, 0.48, 0.03]} />
        <meshStandardMaterial ref={screen} color="#0f172a" emissive="#22d3ee" emissiveIntensity={0.6} />
      </mesh>
      {/* control panel */}
      <mesh position={[0, 0.98, 0.42]} rotation={[0.98, 0, 0]}>
        <boxGeometry args={[0.82, 0.36, 0.04]} />
        <meshStandardMaterial color="#0b1120" />
      </mesh>
      {/* joystick */}
      <group position={[-0.2, 1.05, 0.53]}>
        <mesh>
          <cylinderGeometry args={[0.02, 0.02, 0.12, 10]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <sphereGeometry args={[0.04, 12, 12]} />
          <meshStandardMaterial color="#ef4444" />
        </mesh>
      </group>
      {/* buttons */}
      {buttons.map(([x, c], i) => (
        <mesh key={i} position={[x, 1.02, 0.53]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.03, 0.03, 0.03, 12]} />
          <meshStandardMaterial color={c} />
        </mesh>
      ))}
      {/* screen glow */}
      <pointLight position={[0, 1.4, 0.75]} intensity={0.45} color="#22d3ee" distance={3.2} />
    </group>
  );
}

/** A startup-themed motivational poster drawn to a canvas and mapped onto a framed
 * panel on the left wall. */
function buildPosterTexture(): THREE.CanvasTexture {
  const W = 360;
  const H = 480;
  const cvs = document.createElement("canvas");
  cvs.width = W;
  cvs.height = H;
  const ctx = cvs.getContext("2d")!;
  const sans = "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

  // gradient background
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#4f46e5");
  g.addColorStop(1, "#9333ea");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // upward "growth" line with an arrowhead
  ctx.strokeStyle = "rgba(255,255,255,0.9)";
  ctx.lineWidth = 9;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(55, 380);
  ctx.lineTo(140, 300);
  ctx.lineTo(200, 340);
  ctx.lineTo(305, 215);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(305, 215);
  ctx.lineTo(272, 222);
  ctx.moveTo(305, 215);
  ctx.lineTo(298, 248);
  ctx.stroke();

  // headline
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 52px ${sans}`;
  ctx.fillText("MOVE", W / 2, 95);
  ctx.fillText("FAST", W / 2, 150);
  ctx.font = `800 30px ${sans}`;
  ctx.fillStyle = "#fde68a";
  ctx.fillText("& SHIP IT", W / 2, 195);

  // subtitle
  ctx.font = `600 19px ${sans}`;
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.fillText("dream · build · launch", W / 2, 445);

  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function StartupPoster() {
  const tex = useMemo(() => buildPosterTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  // on the left wall (x ≈ -6.4), facing into the room (+x)
  return (
    <group position={[-6.37, 2.45, -1.0]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry args={[1.5, 2.0, 0.05]} />
        <meshStandardMaterial color="#0f172a" />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[1.36, 1.86]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A small potted succulent (rosette of flat-shaded leaves). */
function Succulent({ position, pot = "#d97706" }: { position: [number, number, number]; pot?: string }) {
  const leaves = [0, 1, 2, 3, 4, 5];
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.055, 0.12, 12]} />
        <meshStandardMaterial color={pot} />
      </mesh>
      {leaves.map((i) => {
        const a = (i / leaves.length) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * 0.05, 0.15, Math.sin(a) * 0.05]} rotation={[0.5, -a, 0]}>
            <coneGeometry args={[0.03, 0.13, 5]} />
            <meshStandardMaterial color="#22c55e" flatShading />
          </mesh>
        );
      })}
      <mesh position={[0, 0.18, 0]}>
        <coneGeometry args={[0.025, 0.1, 5]} />
        <meshStandardMaterial color="#16a34a" flatShading />
      </mesh>
    </group>
  );
}

/** A small potted cactus. */
function Cactus({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <cylinderGeometry args={[0.075, 0.06, 0.12, 12]} />
        <meshStandardMaterial color="#b45309" />
      </mesh>
      <mesh position={[0, 0.26, 0]}>
        <capsuleGeometry args={[0.05, 0.22, 4, 8]} />
        <meshStandardMaterial color="#15803d" flatShading />
      </mesh>
      <mesh position={[0.08, 0.28, 0]} rotation={[0, 0, -0.4]}>
        <capsuleGeometry args={[0.025, 0.09, 4, 6]} />
        <meshStandardMaterial color="#15803d" flatShading />
      </mesh>
      <mesh position={[-0.08, 0.23, 0]} rotation={[0, 0, 0.4]}>
        <capsuleGeometry args={[0.025, 0.08, 4, 6]} />
        <meshStandardMaterial color="#15803d" flatShading />
      </mesh>
    </group>
  );
}

/** A wall shelf on the left wall holding a few succulents/cacti. */
function PlantShelf() {
  return (
    <group position={[-6.37, 1.55, 4.2]} rotation={[0, Math.PI / 2, 0]}>
      {/* plank + brackets (local +z points into the room) */}
      <mesh position={[0, 0, 0.16]} castShadow receiveShadow>
        <boxGeometry args={[1.8, 0.06, 0.32]} />
        <meshStandardMaterial color="#8a6b45" />
      </mesh>
      <mesh position={[-0.75, -0.11, 0.12]}>
        <boxGeometry args={[0.05, 0.2, 0.22]} />
        <meshStandardMaterial color="#6b5537" />
      </mesh>
      <mesh position={[0.75, -0.11, 0.12]}>
        <boxGeometry args={[0.05, 0.2, 0.22]} />
        <meshStandardMaterial color="#6b5537" />
      </mesh>
      <Succulent position={[-0.55, 0.03, 0.16]} />
      <Cactus position={[0.02, 0.03, 0.16]} />
      <Succulent position={[0.58, 0.03, 0.16]} pot="#e11d48" />
    </group>
  );
}

export default function Room3D() {
  const select = useStore((s) => s.select);
  const resetView = useStore((s) => s.resetView);
  const controls = useRef<any>(null);
  const lastMiss = useRef(0);
  const onMissed = () => {
    select(null);
    const now = performance.now();
    if (now - lastMiss.current < 350) resetView(); // double-click empty space → home
    lastMiss.current = now;
  };
  return (
    <div className="relative h-full w-full">
      <div className="pointer-events-none absolute inset-x-0 bottom-20 z-10 flex justify-center">
        <span className="rounded-full border border-[#e8cfaa] bg-[#fffaf0]/75 px-3 py-1 text-[11px] text-[#9a8063] shadow-sm backdrop-blur">
          drag to rotate · right-drag to pan · scroll to zoom · click a desk · double-click empty space to reset
        </span>
      </div>
      <div className="absolute inset-0">
        <Canvas
          shadows
          camera={{ position: HOME_POS, fov: 38 }}
          resize={{ debounce: 0 }}
          onPointerMissed={onMissed}
        >
          <color attach="background" args={["#e7edf2"]} />
          <fog attach="fog" args={["#e7edf2", 22, 46]} />
          <OfficeLights />
          <RoomShell />
          <PlanningBoard />
          <MakerBench />
          <ArcadeMachine />
          <StartupPoster />
          <PlantShelf />
          {AGENT_ORDER.map((k) => (
            <Workstation key={k} agentKey={k} />
          ))}
          <NotificationStation />
          <SpeechBubble />
          <DispatchPlanes />
          <Rig controls={controls} />
          <OrbitControls
            ref={controls}
            makeDefault
            enablePan
            enableRotate
            enableZoom
            enableDamping
            dampingFactor={0.08}
            minPolarAngle={0.35}
            maxPolarAngle={1.35}
            minDistance={4.5}
            maxDistance={17}
          />
        </Canvas>
      </div>
    </div>
  );
}
