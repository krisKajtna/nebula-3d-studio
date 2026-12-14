import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Sparkles,
  Mic,
  Music,
  VolumeX,
  Orbit,
  Sliders,
  Eye,
  EyeOff,
} from 'lucide-react';

type Formation = 'galaxy' | 'torus' | 'sphere' | 'helix';
type PaletteKey = 'cyber' | 'solar' | 'aurora' | 'violet';

const PALETTES: Record<PaletteKey, { name: string; inner: string; outer: string }> = {
  cyber: { name: 'Cyber Cyan', inner: '#38bdf8', outer: '#6366f1' },
  solar: { name: 'Solar Flare', inner: '#fbbf24', outer: '#f43f5e' },
  aurora: { name: 'Aurora', inner: '#34d399', outer: '#0ea5e9' },
  violet: { name: 'Ultraviolet', inner: '#e879f9', outer: '#4f46e5' },
};

const PARTICLE_COUNT = 18000;

function computeFormationTargets(formation: Formation, count: number): Float32Array {
  const out = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    if (formation === 'galaxy') {
      const branches = 5;
      const radius = Math.pow(Math.random(), 0.7) * 6.5;
      const branchAngle = ((i % branches) / branches) * Math.PI * 2;
      const spinAngle = radius * 1.15;
      const scatter = 0.25 + radius * 0.08;
      out[i3] = Math.cos(branchAngle + spinAngle) * radius + (Math.random() - 0.5) * scatter;
      out[i3 + 1] = (Math.random() - 0.5) * (0.7 / (0.3 + radius * 0.35));
      out[i3 + 2] = Math.sin(branchAngle + spinAngle) * radius + (Math.random() - 0.5) * scatter;
    } else if (formation === 'torus') {
      const t = (i / count) * Math.PI * 2 * 12;
      const p = 3;
      const q = 5;
      const r = 2.6 + Math.cos(q * t) * 0.85;
      const tube = (Math.random() - 0.5) * 0.48;
      out[i3] = r * Math.cos(p * t) + tube;
      out[i3 + 1] = Math.sin(q * t) * 1.6 + (Math.random() - 0.5) * 0.45;
      out[i3 + 2] = r * Math.sin(p * t) + (Math.random() - 0.5) * 0.48;
    } else if (formation === 'sphere') {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const radius = 3.6 + Math.sin(theta * 6) * Math.cos(phi * 6) * 0.65;
      out[i3] = radius * Math.sin(phi) * Math.cos(theta);
      out[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      out[i3 + 2] = radius * Math.cos(phi);
    } else {
      // Double helix
      const strand = i % 2 === 0 ? 0 : Math.PI;
      const t = (i / count) * Math.PI * 10 - Math.PI * 5;
      const r = 2.1 + (Math.random() - 0.5) * 0.35;
      out[i3] = Math.cos(t + strand) * r;
      out[i3 + 1] = t * 0.42 + (Math.random() - 0.5) * 0.2;
      out[i3 + 2] = Math.sin(t + strand) * r;
    }
  }
  return out;
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [formation, setFormation] = useState<Formation>('galaxy');
  const [palette, setPalette] = useState<PaletteKey>('cyber');
  const [turbulence, setTurbulence] = useState(0.45);
  const [autoRotate, setAutoRotate] = useState(true);
  const [audioMode, setAudioMode] = useState<'off' | 'synth' | 'mic'>('off');
  const [fps, setFps] = useState(60);
  const [showHud, setShowHud] = useState(true);

  const targetPositionsRef = useRef<Float32Array>(computeFormationTargets('galaxy', PARTICLE_COUNT));
  const paletteRef = useRef<PaletteKey>(palette);
  const turbulenceRef = useRef<number>(turbulence);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioStopRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetPositionsRef.current = computeFormationTargets(formation, PARTICLE_COUNT);
  }, [formation]);

  useEffect(() => {
    paletteRef.current = palette;
  }, [palette]);

  useEffect(() => {
    turbulenceRef.current = turbulence;
  }, [turbulence]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  const stopAudio = () => {
    if (audioStopRef.current) {
      audioStopRef.current();
      audioStopRef.current = null;
    }
    analyserRef.current = null;
    setAudioMode('off');
  };

  const startSynth = () => {
    stopAudio();
    const ctx = audioCtxRef.current ?? new AudioContext();
    audioCtxRef.current = ctx;
    if (ctx.state === 'suspended') ctx.resume();

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;

    const masterGain = ctx.createGain();
    masterGain.gain.value = 0.08;
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    const freqs = [110, 164.81, 220, 277.18];
    const oscs: OscillatorNode[] = [];
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 1.6;
    lfoGain.gain.value = 0.05;
    lfo.connect(lfoGain);
    lfoGain.connect(masterGain.gain);
    lfo.start();

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.value = f;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 540 + idx * 180;
      osc.connect(filter);
      filter.connect(masterGain);
      osc.start();
      oscs.push(osc);
    });

    analyserRef.current = analyser;
    setAudioMode('synth');
    audioStopRef.current = () => {
      oscs.forEach((o) => {
        try {
          o.stop();
        } catch {
          // ignore
        }
      });
      try {
        lfo.stop();
      } catch {
        // ignore
      }
      masterGain.disconnect();
    };
  };

  const startMic = async () => {
    stopAudio();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = audioCtxRef.current ?? new AudioContext();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') ctx.resume();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      source.connect(analyser);
      analyserRef.current = analyser;
      setAudioMode('mic');
      audioStopRef.current = () => {
        stream.getTracks().forEach((t) => t.stop());
        source.disconnect();
      };
    } catch {
      setAudioMode('off');
    }
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x020617, 0.055);

    const camera = new THREE.PerspectiveCamera(
      60,
      container.clientWidth / container.clientHeight,
      0.1,
      100
    );
    camera.position.set(0, 2.2, 9.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setClearColor(0x020617, 1);
    container.appendChild(renderer.domElement);

    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(targetPositionsRef.current);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.055,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const points = new THREE.Points(geometry, material);
    scene.add(points);

    // Drag orbit controls
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    let rotX = 0.25;
    let rotY = 0;
    let targetZoom = 9.5;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      rotY += dx * 0.006;
      rotX = Math.max(-1.4, Math.min(1.4, rotX + dy * 0.006));
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      targetZoom = Math.max(4, Math.min(16, targetZoom + e.deltaY * 0.005));
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    const innerColor = new THREE.Color();
    const outerColor = new THREE.Color();
    const mixedColor = new THREE.Color();
    const freqData = new Uint8Array(64);

    let rafId = 0;
    let frames = 0;
    let lastFpsTime = performance.now();
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      let audioBoost = 0;
      if (analyserRef.current) {
        analyserRef.current.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < 16; i++) sum += freqData[i];
        audioBoost = sum / (16 * 255);
      }

      const pal = PALETTES[paletteRef.current];
      innerColor.set(pal.inner);
      outerColor.set(pal.outer);

      const posAttr = geometry.attributes.position as THREE.BufferAttribute;
      const colAttr = geometry.attributes.color as THREE.BufferAttribute;
      const targets = targetPositionsRef.current;
      const turb = turbulenceRef.current + audioBoost * 1.4;

      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const i3 = i * 3;
        const tx = targets[i3];
        const ty = targets[i3 + 1];
        const tz = targets[i3 + 2];

        const wave = Math.sin(t * 1.8 + tx * 0.9 + tz * 0.9) * 0.16 * turb;
        const pulse = 1 + audioBoost * 0.35;

        positions[i3] += (tx * pulse - positions[i3]) * 0.06;
        positions[i3 + 1] += (ty * pulse + wave - positions[i3 + 1]) * 0.06;
        positions[i3 + 2] += (tz * pulse - positions[i3 + 2]) * 0.06;

        const dist = Math.min(1, Math.hypot(positions[i3], positions[i3 + 1], positions[i3 + 2]) / 6.5);
        mixedColor.copy(innerColor).lerp(outerColor, dist);
        colors[i3] = mixedColor.r;
        colors[i3 + 1] = mixedColor.g;
        colors[i3 + 2] = mixedColor.b;
      }

      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;

      if (autoRotateRef.current && !isDragging) {
        rotY += 0.0035 + audioBoost * 0.012;
      }
      points.rotation.y += (rotY - points.rotation.y) * 0.12;
      points.rotation.x += (rotX - points.rotation.x) * 0.12;
      camera.position.z += (targetZoom - camera.position.z) * 0.08;
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);

      frames++;
      const now = performance.now();
      if (now - lastFpsTime >= 600) {
        setFps(Math.round((frames * 1000) / (now - lastFpsTime)));
        frames = 0;
        lastFpsTime = now;
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      stopAudio();
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    };
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none">
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Bar */}
      <div className="fixed top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        <div className="pointer-events-auto bg-slate-900/75 backdrop-blur-md border border-slate-800 rounded-2xl px-4 py-2.5 flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight leading-none">Nebula 3D Studio</h1>
            <p className="text-[11px] text-slate-400 mt-0.5">
              18,000 GPU Particles • {fps} FPS • Drag to Orbit
            </p>
          </div>
        </div>

        <button
          onClick={() => setShowHud((s) => !s)}
          className="pointer-events-auto p-2.5 rounded-xl bg-slate-900/75 backdrop-blur-md border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
          title="Toggle Controls"
        >
          {showHud ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>

      {/* Bottom Controls HUD */}
      {showHud && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 w-[92vw] max-w-3xl bg-slate-900/80 backdrop-blur-xl border border-slate-800/90 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-2xl">
          {/* Formations */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              3D Formation
            </span>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'galaxy', label: 'Galaxy' },
                  { id: 'torus', label: 'Torus Knot' },
                  { id: 'sphere', label: 'Quantum' },
                  { id: 'helix', label: 'Helix' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFormation(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                    formation === f.id
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'bg-slate-800/80 text-slate-300 hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Color Palette */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Palette
            </span>
            <div className="flex gap-1.5">
              {(Object.keys(PALETTES) as PaletteKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setPalette(key)}
                  className={`w-7 h-7 rounded-lg border-2 transition cursor-pointer ${
                    palette === key ? 'border-white scale-110' : 'border-transparent opacity-70'
                  }`}
                  style={{
                    background: `linear-gradient(135deg, ${PALETTES[key].inner}, ${PALETTES[key].outer})`,
                  }}
                  title={PALETTES[key].name}
                />
              ))}
            </div>
          </div>

          {/* Turbulence + Orbit */}
          <div className="flex items-center gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Sliders className="w-3 h-3" /> Wave
              </span>
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.05}
                value={turbulence}
                onChange={(e) => setTurbulence(Number(e.target.value))}
                className="w-20 accent-sky-400"
              />
            </div>

            <button
              onClick={() => setAutoRotate((r) => !r)}
              className={`p-2 rounded-lg border text-xs cursor-pointer ${
                autoRotate
                  ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
              title="Auto Rotate"
            >
              <Orbit className="w-4 h-4" />
            </button>
          </div>

          {/* Audio Reactivity */}
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Audio Reactive
            </span>
            <div className="flex gap-1.5">
              <button
                onClick={audioMode === 'synth' ? stopAudio : startSynth}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer ${
                  audioMode === 'synth'
                    ? 'bg-emerald-500 text-slate-950 font-semibold'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Music className="w-3.5 h-3.5" /> Synth
              </button>
              <button
                onClick={audioMode === 'mic' ? stopAudio : startMic}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 cursor-pointer ${
                  audioMode === 'mic'
                    ? 'bg-rose-500 text-white font-semibold'
                    : 'bg-slate-800 text-slate-300 hover:text-white'
                }`}
              >
                <Mic className="w-3.5 h-3.5" /> Mic
              </button>
              {audioMode !== 'off' && (
                <button
                  onClick={stopAudio}
                  className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                  title="Mute"
                >
                  <VolumeX className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
