import { FirelabApp } from '@/components/FirelabApp';

export default function Home() {
  return (
    <>
      <FirelabApp />
      <article className="sr-only">
        <h1>FIRELAB AR — Real-Time 3D Hand-Tracking Webcam Simulator</h1>
        <p>
          Experience real-time browser augmented reality with 21-point MediaPipe
          hand tracking and Three.js WebGL rendering. Hold, aim, clutch, rack,
          pump, and reload life-size 3D models of the Glock 17 Gen 5 and
          Mossberg 590 directly in your hands. All computer vision runs 100%
          locally in your browser with zero video recording or uploads.
        </p>
      </article>
    </>
  );
}
