# LIVE PHOTO AVATAR

**Upload • Animate • Control** — A local-first browser studio that transforms static portrait photographs into real-time, controllable **3D volumetric avatars** driven by your webcam, microphone, uploaded audio, or manual studio controls.

Built with **React 19**, **TypeScript**, **Vite 6**, **Tailwind CSS v4**, **Three.js**, **MediaPipe Tasks Vision** (`FaceLandmarker` & `ImageSegmenter`), **Web Audio API**, and **MediaRecorder** in a crisp desktop-first light studio interface (`1280×720+`).

---

## Core Workflow

1. **Upload a Portrait (`PNG` / `JPG` / `WEBP`)** via drag-and-drop or file picker.
2. **Analyze & Separate Layers**: MediaPipe `FaceLandmarker` (`IMAGE` mode, up to 5 faces) detects 478 3D landmarks while MediaPipe `ImageSegmenter` (`selfie_segmenter.tflite`) separates the subject from the background and diffuses a clean static background plate.
3. **Animate Live in 3D**:
   - Drive the avatar with your **Webcam** (`FaceTrackingEngine` + neutral `CALIBRATE` pose + adaptive 1€ filter).
   - Trigger **Emotions**, **Eye/Mouth Controls**, **Manual Head Grid**, **Alive Mode**, and **Animation Presets**.
   - Sync mouth and jaw motion to live **Microphone** or **Audio File** playback (`MP3`, `WAV`, `OGG`, `M4A`, `WEBM`).
   - Optionally enhance side angles & inner mouth detail with the built-in **Nano Banana 3** multi-view rig (`Left 3/4`, `Right 3/4`, `Open-Mouth & Teeth`, `Monocular Depth Map`).
4. **Export**: Capture PNG screenshots or record WebM videos directly from the live rendered canvas.

---

## Features

### 1. Light Desktop Studio Workspace
- **Fixed Compact Header**: Brand indicator (`LIVE PHOTO AVATAR` • `Upload • Animate • Control`), `Upload/Replace Photo`, `Nano Banana 3`, `Reset Avatar`, `Remove`, workspace status, vision engine readiness badge, camera state, and `Local` privacy badge.
- **3-Column Studio Layout (`1280×720` first)**:
  - **Left Panel**: `LIVE CAMERA` (`SETUP`, `START LIVE`/`STOP LIVE`, `CALIBRATE`, `MIRROR`, `SMOOTHNESS`, `MOTION STRENGTH`, `MAX HEAD TURN`, `BODY FOLLOW` with bilingual helper notes), `HEAD` (4-row tilt/direction/zoom/reset grid), and `LIFE / SETTINGS` (`Alive Mode`, idle drift, natural blinking, micro-expressions, breathing motion, intensity & speed sliders).
  - **Center Preview Workspace**: Large WebGL Three.js 3D viewport preserving original portrait proportions, wireframe `3D Mesh` toggle, lighting presets (`Neutral`, `Warm Studio`, `Cool Key`, `Dramatic Rim`), zoom control, and fullscreen mode.
  - **Right Panel**: `EYES` (`Eye Open`, `Blink`, `Left Wink`, `Right Wink`), `MOUTH` (`Mouth Open`, `Mouth Close`, size/intensity/speed sliders), `EMOTIONS` (`Smile`, `Laugh`, `Sad`, `Angry`, `Surprise`, `Shocked`, `Thinking`, `Shy`), `LIP SYNC`, and `ANIMATIONS` (`Nod`, `Shake`, `Look Around`, `Talk`).
  - **Bottom Toolbar**: Preview zoom slider, PNG `Screenshot`, WebM `Record`/`Stop Recording` (with live elapsed timer and optional audio stream toggle), lighting selector, `Full Screen`, and `Fine Tune` calibration modal.

### 2. 3D Volumetric Avatar Engine (`Three3DAvatarEngine`)
- Constructs a high-density foreground head/torso 3D relief grid (`104×128`) over a separately inpainted background plate so rotating the head never drags or smears background pixels.
- Synthesizes an anatomical oral cavity with upper/lower teeth & tongue shading (or blends a real open-mouth layer when using a Nano Banana 3 multi-view rig).
- Smooths webcam tracking signals with an adaptive **1€ (One Euro) filter** (`OneEuroFilter`) and second-order spring-damper physics (`SpringChannel`) for organic neck/shoulder follow and micro-inertia.
- Also retains `PhotoMeshEngine` (2D Bowyer-Watson Delaunay WebGL triangulation) and `OptionalLivePortraitAdapter` (`AvatarAnimationEngineAdapter`) for pluggable rendering backends.

### 3. Audio-Reactive Lip Sync (`AudioLipSyncEngine`)
- **Microphone Mode**: Captures live mic input via Web Audio `AnalyserNode` (`MIC LIP-SYNC` toggle + `MIC SENSITIVITY`).
- **Audio File Mode**: Loads uploaded audio files with Play / Pause / Stop / `Make Video` synchronized recording workflow.
- Uses `AudioReactiveEnvelopeAdapter` implementing `AudioToVisemeAdapter` (RMS amplitude + 120 Hz–3400 Hz speech-band energy estimation for `sil` / `aa` / `ee` / `oh` mouth shaping), ready for a future phoneme-level viseme engine.

### 4. Recording, Screenshot & Fine-Tuning
- **PNG Screenshot**: Captures the live rendered WebGL frame (not the static source image).
- **WebM Video Recording**: Uses `RecordingEngine` (`MediaRecorder` + `canvas.captureStream(30)` with VP9/VP8 + optional Opus audio).
- **Fine Tune Modal**: Persists granular calibration across Face (`scale`, `pos X/Y`, `deformation intensity`, `head rotation sensitivity`), Eyes (`movement`, `blink speed`, `blink frequency`), Mouth (`width`, `opening`, `lip sensitivity`), and Animation (`transition speed`, `smoothing`, `idle intensity`) into `localStorage`.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript (~5.7), Vite 6, Tailwind CSS v4, Lucide React |
| **Computer Vision** | `@mediapipe/tasks-vision` (`FaceLandmarker` + `ImageSegmenter`) |
| **3D / Rendering** | Three.js (`THREE.WebGLRenderer`, custom GLSL shaders), HTML5 Canvas / WebGL2 |
| **Signal & Motion** | Custom 1€ Low-Pass Filter, Spring-Damper Physics, Blendshape Pose Blender |
| **Audio & Export** | Web Audio API (`AudioContext`, `AnalyserNode`), `MediaRecorder` API |
| **Optional AI Proxy** | Vite Node middleware (`server/nanoBananaPlugin.ts`) for Gemini / Nano Banana 3 |

---

## Installation & Running

### Prerequisites

- **Node.js** `18+` (tested with Node.js `v22`) and **npm**

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

Open the local URL printed by Vite (default: `http://localhost:5173`).

### Type Check & Production Build

```bash
npm run lint
npm run build
npm run preview
```

> Local MediaPipe WASM binaries and models (`face_landmarker.task` and `selfie_segmenter.tflite`) are bundled under `public/mediapipe/` with automatic CDN fallback so local startup and offline-friendly asset loading work reliably.

---

## Required Browser Permissions

- **Camera (`navigator.mediaDevices.getUserMedia({ video })`)**: Requested only when clicking **SETUP** or **START LIVE** in `LIVE CAMERA`.
- **Microphone (`navigator.mediaDevices.getUserMedia({ audio })`)**: Requested only when toggling **MIC LIP-SYNC** in `LIP SYNC` or explicitly recording with microphone audio.
- **Secure Context**: Browsers require `http://localhost` or `https://` for camera and microphone access.
- **Local-First Privacy**: All core face detection, segmentation, 3D deformation, webcam tracking, audio analysis, and recording happen locally inside your browser. Portraits and audio are never sent to external servers unless you explicitly confirm consent inside **Nano Banana 3** or enable a remote adapter.

---

## How Webcam Tracking Works

1. **SETUP** checks device availability and opens the webcam stream.
2. **START LIVE** runs MediaPipe `FaceLandmarker` (`VIDEO` mode) in its own loop, reading:
   - 3D head Euler angles (`yaw`, `pitch`, `roll`) from the 4×4 `facialTransformationMatrixes` output (with geometric eye/nose fallback).
   - Normalized face translation (`headX`, `headY`).
   - 52 facial blendshape weights (`eyeBlinkLeft/Right`, `eyeWideLeft/Right`, `jawOpen`, `mouthSmileLeft/Right`, `mouthFrownLeft/Right`, `browInnerUp`, `browOuterUp`, `browDown`, `cheekSquint`, and gaze directions).
3. **CALIBRATE** captures your resting head pose and neutral facial blendshapes as the zero reference frame.
4. `FaceTrackingEngine` filters tracking jitter via `OneEuroFilter`, applies `MOTION STRENGTH`, soft-clamps head rotation within `MAX HEAD TURN` (`0°–60°`), applies user `SMOOTHNESS`, and composes smoothly with manual `HEAD` buttons, `Alive Mode`, `EMOTIONS`, and `ANIMATIONS`.

---

## Optional: Nano Banana 3 Multi-View 3D Rigging

By default, **LIVE PHOTO AVATAR** works completely locally from a single uploaded portrait.

To generate dedicated **Left 3/4**, **Right 3/4**, **Open-Mouth & Real Teeth**, and **Monocular Depth Map** reference plates for sharper side turns and interior mouth realism (`gemini-nano-banana-3`, `gemini-3-pro-image-preview`, or `gemini-2.5-flash-image`):

1. **Configure API Key on the Proxy Server (Recommended)**:
   Create a `.env` file in the project root (ignored by Git via `.gitignore`):
   ```env
   GEMINI_API_KEY=your_google_ai_studio_api_key
   ```
   `server/nanoBananaPlugin.ts` exposes `GET /api/nano-banana/status` and `POST /api/nano-banana/generate-rig` on Vite `dev` and `preview` servers so your key stays strictly on the server side and out of frontend bundles.
2. **Use in the Studio**:
   Upload a portrait, click **Nano Banana 3** in the header, grant explicit consent, and generate the multi-view rig — or open the **Import Multi-View Pack (Offline)** tab to upload local pre-rendered angle images without any API key.

### Optional Generative Reenactment Backend

`src/services/remoteBackendAdapter.ts` exports `OptionalLivePortraitAdapter` (`AvatarAnimationEngineAdapter`), providing a clean extension point for connecting a self-hosted GPU backend (such as LivePortrait over FastAPI) with explicit user consent.

---

## Project Structure

```text
├── public/mediapipe/
│   ├── models/                 # face_landmarker.task & selfie_segmenter.tflite
│   └── wasm/                   # MediaPipe Tasks Vision WASM runtime
├── server/
│   └── nanoBananaPlugin.ts     # Vite server proxy for /api/nano-banana/*
├── src/
│   ├── components/
│   │   ├── Animations/         # Nod, Shake, Look Around, Talk presets
│   │   ├── BottomToolbar/      # Zoom, Screenshot, Record, Lighting, Fullscreen, Fine Tune
│   │   ├── CameraControls/     # Live Camera setup, calibration, motion sliders
│   │   ├── common/             # CollapsibleCard, StudioSlider, StudioToggle
│   │   ├── Emotions/           # 8 smooth expression presets
│   │   ├── FacialControls/     # Eyes & Mouth direct animation controls
│   │   ├── FineTune/           # Persistent localStorage calibration modal
│   │   ├── HeadControls/       # 4-row head orientation & zoom grid
│   │   ├── Header/             # Fixed studio bar, upload/rig actions, status pills
│   │   ├── LeftControlPanel/   # Left control column
│   │   ├── LifeSettings/       # Alive Mode, blink, breathing & idle controls
│   │   ├── LipSync/            # Mic & audio file playback + Make Video
│   │   ├── MainAvatarPreview/  # Center WebGL viewport & HUD
│   │   ├── NanoBanana/         # Nano Banana 3 API & offline multi-view pack modal
│   │   ├── RightControlPanel/  # Right control column
│   │   └── UploadDialog/       # Drag-and-drop & multi-face selector modal
│   ├── engines/
│   │   ├── AudioLipSyncEngine.ts
│   │   ├── AvatarAnimationEngine.ts
│   │   ├── FaceTrackingEngine.ts
│   │   ├── OneEuroFilter.ts
│   │   ├── PhotoMeshEngine.ts
│   │   ├── RecordingEngine.ts
│   │   └── Three3DAvatarEngine.ts
│   ├── hooks/
│   │   ├── useAudioAnalysis.ts
│   │   ├── useFaceTracking.ts
│   │   ├── useRecording.ts
│   │   └── useWebcam.ts
│   ├── services/
│   │   ├── imageProcessingService.ts
│   │   ├── mediaPipeService.ts
│   │   ├── nanoBananaService.ts
│   │   ├── portrait3DService.ts
│   │   └── remoteBackendAdapter.ts
│   ├── styles/                 # Light theme tokens & studio CSS
│   └── types/                  # TypeScript interfaces for avatar, animation, controls, rig
├── index.html
├── package.json
└── vite.config.ts
```

---

## Current Limitations

- **Single-Photo Depth Synthesis**: Without a Nano Banana 3 multi-view rig, single-photo 3D volumetric deformation cannot reveal completely occluded rear geometry (such as the back of the head or far side of an ear) at extreme angles. Keeping `MAX HEAD TURN` between `20°–32°` yields the most natural results.
- **Audio-Reactive Lip Sync**: The built-in browser lip-sync engine uses RMS amplitude and speech-band spectral energy rather than full acoustic phoneme recognition (`AudioToVisemeAdapter` is provided for external phoneme engines).
- **Hardware Media Permissions in Automation**: Testing live webcam and microphone capture requires granting browser media permissions (or launching Chromium with `--use-fake-device-for-media-stream`).

---

## License

Provided for local development, experimentation, and personal studio workflows.
