import { useEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import type * as THREE from 'three';
import { useApp } from '../../navigator';
import { useThemeStore } from '../../shell/theme';
import { SceneController } from './controller';

/** Bridges R3F (renderer, loop, resize) to the imperative SceneController. */
function Driver({ overlay, leaders }: { overlay: React.RefObject<HTMLDivElement | null>; leaders: React.RefObject<SVGSVGElement | null> }) {
  const { scene, camera, gl, size } = useThree();
  const ctl = useRef<SceneController | null>(null);

  useEffect(() => {
    const c = new SceneController(scene, camera as THREE.OrthographicCamera, gl.domElement, overlay.current!, leaders.current!);
    ctl.current = c;
    const unsub = useThemeStore.subscribe((s) => c.setTheme(s.theme === 'dark'));
    return () => { unsub(); c.dispose(); ctl.current = null; };
  }, [scene, camera, gl, overlay, leaders]);

  useEffect(() => { ctl.current?.resize(size.width, size.height); }, [size]);

  useFrame((_, dt) => ctl.current?.frame(dt));
  return null;
}

/** The engine on stage. The loop stops in Theory (frameloop "never"); nothing renders off screen. */
export default function EngineScene() {
  const mode = useApp((s) => s.mode);
  const overlay = useRef<HTMLDivElement>(null);
  const leaders = useRef<SVGSVGElement>(null);
  return (
    <>
      <div className="scene-host">
        <Canvas
          orthographic
          flat
          dpr={[1, 2]}
          gl={{ antialias: true, alpha: true }}
          camera={{ manual: true, position: [7, 7, 10.5], near: 0.1, far: 200 }}
          frameloop={mode === 'engine' ? 'always' : 'never'}
        >
          <Driver overlay={overlay} leaders={leaders} />
        </Canvas>
      </div>
      <div className="overlay" ref={overlay}><svg ref={leaders} /></div>
    </>
  );
}
