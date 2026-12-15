"use client";

import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import { Float, OrbitControls, useGLTF } from "@react-three/drei";

export const POT_MODEL_URL = "/models/old_pot.glb";

/** Model-local bounds, measured from the GLB (base at y=0, top at ~6.07). */
const MODEL_HEIGHT = 6.068;
const MODEL_BASE_Y = 0.1;
const LIQUID_RADIUS = 2.05;

/** Clamps a balance/limit fraction to [0, 1]. Unknown or invalid stays null. */
export function clampFillFraction(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  return Math.min(1, Math.max(0, value));
}

/** Balance fraction of the monthly limit, or null when either value is unknown. */
export function fillFraction(balance: bigint | null, monthlyLimit: bigint | null): number | null {
  if (balance === null || monthlyLimit === null || monthlyLimit <= BigInt(0)) return null;
  return clampFillFraction(Number((balance * BigInt(10000)) / monthlyLimit) / 10000);
}

/** Which ambient motion the scene may run. Dragging always works. */
export function sceneMotionSettings(reducedMotion: boolean) {
  return { autoRotate: !reducedMotion, float: !reducedMotion, drag: true };
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

/** True when this browser can create a WebGL context. */
export function hasWebGLSupport(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

/** Plain static card shown instead of the 3D view. The balance stays visible. */
export function PotSceneFallback({
  name,
  balanceLabel,
  note = "3D view is not available in this browser.",
}: {
  name: string;
  balanceLabel: string;
  note?: string;
}) {
  return (
    <div className="app-pot-fallback" data-testid="pot-scene-fallback">
      <p className="app-pot-token">Pot</p>
      <p className="app-pot-name">{name}</p>
      <p className="app-pot-balance">{balanceLabel}</p>
      <p className="muted" style={{ margin: 0 }}>{note}</p>
    </div>
  );
}

class SceneErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function PotModel({ fraction }: { fraction: number }) {
  const { scene } = useGLTF(POT_MODEL_URL);
  const liquidHeight = Math.max(0.02, MODEL_HEIGHT * fraction * 0.92);
  const showLiquid = fraction > 0.01;
  return (
    <group position={[0, -1.55, 0]} scale={0.55}>
      <primitive object={scene} />
      {showLiquid && (
        <mesh position={[0, MODEL_BASE_Y + liquidHeight / 2, 0]}>
          <cylinderGeometry args={[LIQUID_RADIUS, LIQUID_RADIUS * 0.92, liquidHeight, 40]} />
          <meshStandardMaterial color="#b08954" roughness={0.35} metalness={0.1} />
        </mesh>
      )}
    </group>
  );
}

export type PotSceneProps = {
  name: string;
  /** Readable balance, e.g. "20 USDC". Shown in the fallback and as the scene label. */
  balanceLabel: string;
  /** Balance as a fraction of the monthly limit (0..1), or null when unknown. */
  fillFraction: number | null;
};

export default function PotScene({ name, balanceLabel, fillFraction: fractionInput }: PotSceneProps) {
  const reducedMotion = usePrefersReducedMotion();
  const webgl = useMemo(() => hasWebGLSupport(), []);
  const fraction = clampFillFraction(fractionInput);
  const settings = sceneMotionSettings(reducedMotion);

  const fallback = <PotSceneFallback name={name} balanceLabel={balanceLabel} />;
  if (!webgl || fraction === null) return fallback;

  return (
    <SceneErrorBoundary fallback={fallback}>
      <div
        className="app-pot-scene"
        role="img"
        aria-label={`${name} pot, ${balanceLabel}. Drag to turn the pot.`}
        data-testid="pot-scene"
      >
        <Canvas
          camera={{ position: [0, 1.6, 8.5], fov: 40 }}
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
          style={{ height: 320, width: "100%" }}
        >
          <ambientLight intensity={0.9} />
          <directionalLight position={[4, 6, 4]} intensity={1.4} />
          <directionalLight position={[-4, 3, -2]} intensity={0.5} />
          <Suspense fallback={null}>
            <Float
              enabled={settings.float}
              speed={1.4}
              rotationIntensity={0.15}
              floatIntensity={0.5}
              floatingRange={[-0.04, 0.04]}
            >
              <PotModel fraction={fraction} />
            </Float>
          </Suspense>
          <OrbitControls
            enablePan={false}
            enableZoom={false}
            autoRotate={settings.autoRotate}
            autoRotateSpeed={0.9}
            minPolarAngle={Math.PI / 4}
            maxPolarAngle={Math.PI / 1.7}
          />
        </Canvas>
      </div>
    </SceneErrorBoundary>
  );
}
