import { useEffect, useRef, useState } from 'react';
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

export interface HandData {
  x: number;
  y: number;
  isPinching: boolean;
}

export function useHandTracking() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [handLandmarker, setHandLandmarker] = useState<HandLandmarker | null>(null);
  const [handData, setHandData] = useState<HandData | null>(null);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm"
        );
        const landmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        });
        if (active) setHandLandmarker(landmarker);
      } catch (err) {
        console.error("Failed to initialize MediaPipe:", err);
      }
    };
    init();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!handLandmarker) return;

    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    videoRef.current = video;

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } })
      .then((stream) => {
        video.srcObject = stream;
        video.addEventListener('loadeddata', predictWebcam);
      })
      .catch(err => console.error("Webcam access denied:", err));

    let lastVideoTime = -1;
    let animationFrameId: number;

    const predictWebcam = () => {
      if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const results = handLandmarker.detectForVideo(video, performance.now());
        
        if (results.landmarks && results.landmarks.length > 0) {
          const landmarks = results.landmarks[0];
          const indexTip = landmarks[8];
          const thumbTip = landmarks[4];
          
          // Calculate distance for pinch
          const dx = indexTip.x - thumbTip.x;
          const dy = indexTip.y - thumbTip.y;
          const dz = indexTip.z - thumbTip.z;
          const distance = Math.sqrt(dx*dx + dy*dy + dz*dz);
          
          const isPinching = distance < 0.08; // threshold
          
          // Use a point between thumb and index for the cursor
          const cx = (indexTip.x + thumbTip.x) / 2;
          const cy = (indexTip.y + thumbTip.y) / 2;

          setHandData({
            x: 1 - cx, // Mirror X
            y: cy,
            isPinching
          });
        } else {
          setHandData(null);
        }
      }
      animationFrameId = requestAnimationFrame(predictWebcam);
    };

    return () => {
      cancelAnimationFrame(animationFrameId);
      if (video.srcObject) {
        (video.srcObject as MediaStream).getTracks().forEach(track => track.stop());
      }
    };
  }, [handLandmarker]);

  return handData;
}
