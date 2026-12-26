import { FirelabApp } from '@/components/FirelabApp';

export default function Home() {
  return (
    <>
      <FirelabApp />
      <article className="sr-only">
        <h1>
          GRIPFIRE — Free Webcam AR Gun Game &amp; 3D Hand-Tracking Action Play
        </h1>
        <p>
          Play GRIPFIRE directly in your browser using your webcam. Powered by
          real-time 21-point MediaPipe hand tracking and Three.js WebGL,
          GRIPFIRE attaches life-size 3D models of the Glock 17 Gen 5 and
          Mossberg 590 directly to your real hands — with zero downloads and
          100% local in-browser privacy.
        </p>
        <h2>Real-Time Two-Handed AR Action Mechanics</h2>
        <ul>
          <li>
            Index-finger trigger squeeze with recoil kick, muzzle flash, brass
            casing ejection, and synthesized acoustic sound effects.
          </li>
          <li>
            Two-hand grip clutching to stabilize aim and cut recoil by 60%.
          </li>
          <li>
            Two-hand 1:1 slide racking, automatic slide lock on empty, and
            two-hand magazine pull-out &amp; reload.
          </li>
          <li>
            Two-hand Mossberg 590 pump-action fore-end cycling and shell
            loading.
          </li>
          <li>
            Natural finger, palm, and body depth occlusion so your hand wraps
            around the 3D weapon.
          </li>
        </ul>
      </article>
    </>
  );
}
