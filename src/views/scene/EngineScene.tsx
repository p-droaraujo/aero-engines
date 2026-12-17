import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useApp } from '../../navigator';
import { useThemeStore } from '../../shell/theme';
import { useLang } from '../../shell/lang';
import { SceneController } from './controller';

/** The engine on stage: a plain WebGLRenderer, a resize observer and one requestAnimationFrame loop. */
export default function EngineScene() {
  const host = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const leaders = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = host.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
    const ctl = new SceneController(scene, camera, renderer.domElement, overlay.current!, leaders.current!);
    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      ctl.resize(w, h);
    };
    // resizing clears the canvas after this frame was drawn: draw again now, or it would flash blank
    const ro = new ResizeObserver(() => {
      resize();
      if (useApp.getState().mode !== 'engine') return;
      ctl.frame(0);
      renderer.render(scene, camera);
    });
    ro.observe(el);
    resize();
    const unsubTheme = useThemeStore.subscribe((s) => ctl.setTheme(s.theme === 'dark'));
    const unsubLang = useLang.subscribe(() => ctl.relabel());
    const unsub = () => { unsubTheme(); unsubLang(); };
    // the loop stops in Theory and while the browser tab is hidden (requestAnimationFrame pauses)
    const clock = new THREE.Timer();
    let raf = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      clock.update(t);
      if (useApp.getState().mode !== 'engine') return;
      ctl.frame(clock.getDelta());
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      unsub();
      ro.disconnect();
      ctl.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <>
      <div className="scene-host" ref={host} />
      <div className="overlay" ref={overlay}><svg ref={leaders} /></div>
    </>
  );
}
