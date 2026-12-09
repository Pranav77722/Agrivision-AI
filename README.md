# 🌾 Agrivision AI+

> **ML-Powered Crop Pathology, Grad-CAM Explainability, Yield Forecasting & Agronomic Advisory Platform for Indian Farmers**

[![GitHub Release](https://img.shields.io/badge/Release-v1.0.1%20APK-1B5E20.svg?logo=android)](https://github.com/Pranav77722/Agrivision-AI/releases/tag/v1.0.1)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-blue.svg?logo=python)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688.svg?logo=fastapi)](https://fastapi.tiangolo.com)
[![React Native Expo](https://img.shields.io/badge/Expo-SDK%2058-000000.svg?logo=expo)](https://expo.dev)
[![ONNX Runtime](https://img.shields.io/badge/ONNX%20Runtime-133%20Classes-5C4EE5.svg)](https://onnxruntime.ai)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28.svg?logo=firebase)](https://firebase.google.com)
[![Cloudinary](https://img.shields.io/badge/Cloudinary-Media%20CDN-3448C5.svg?logo=cloudinary)](https://cloudinary.com)

Agrivision AI+ is a full-stack mobile and FastAPI precision agriculture application built for Indian farmers. Farmers can capture or pick a crop photo, verify botanical foliage before inference, diagnose crop diseases via a 133-class ONNX classifier + multimodal vision engine, inspect zoomable Grad-CAM lesion heatmaps, save or share illustrated PDF advisory reports over WhatsApp and other apps, forecast harvest yield, scan for pests, consult the 24x7 Kisan Advisor, and sync everything securely across devices with Firebase Auth, Firestore, and Cloudinary — in **English**, **मराठी (Marathi)**, and **हिंदी (Hindi)**.

---

## 📱 Download Android App (v1.0.1)

- **GitHub Release Page:** https://github.com/Pranav77722/Agrivision-AI/releases/tag/v1.0.1
- **Direct APK Download:** https://github.com/Pranav77722/Agrivision-AI/releases/download/v1.0.1/Agrivision-AI-Plus-v1.0.1.apk
- **Package ID:** `com.agrivision.ai` | **Version:** `1.0.1` (`versionCode: 2`, `arm64-v8a`, Android 7.0+)

---

## 📸 Implemented App Features

### 1. 🔬 133-Class ML Crop Disease Diagnosis Pipeline
- **Leaf & Plant Pre-Check (`PlantLeafDetector`)**: Rejects non-plant images (faces, indoor objects, empty frames) using Excess Green Index / Normalized Excess Green (`NExG`), `YCrCb` skin-chroma filtering, and optional MobileNetV2 semantic verification before running pathology inference.
- **Hybrid ML Disease Classification (`Sarox RepViT-M0.9 ONNX` + `NVIDIA Vision Engine`)**:
  - Evaluates against 133 crop-organ disease classes via ONNX Runtime (`backend/app/ml/weights/sarox_agridetect/model.onnx`) paired with multimodal vision enrichment (`NvidiaVisionService`) and multi-model consensus breakdown (`ensemble/index.tsx`).
  - Supports **Auto Detect (ML)** and 11 selectable crops in the scanner UI: Tomato, Potato, Wheat, Rice/Paddy, Maize/Corn, Cotton, Soybean, Sugarcane, Chilli/Pepper, Apple, and Grape (including tuber/storage conditions).
- **Animated ML Scanner Loader (`LeafScanLaserOverlay` & `MlStageStepper`)**: Live laser-sweep viewfinder animation and 4-stage progress feedback during analysis (`Checking foliage` -> `ML Model Analyzing 133 classes` -> `Mapping Grad-CAM & severity %` -> `Syncing Cloudinary + Firebase`).

### 2. 🔍 Interactive Zoomable Leaf & Grad-CAM Viewer
- **Inline & Fullscreen Photo Switching (`ZoomableImageModal`)**: On both new results (`diagnosis/results.tsx`) and saved historical results (`diagnosis/[id].tsx`, `explainability/index.tsx`), tap any photo to open a fullscreen interactive viewer with:
  - Smooth **pinch-to-zoom** (`1×`–`5×`), pan, double-tap zoom (`1×` ↔ `2.5×`), and one-handed `-` / `Reset` / `+` buttons (`react-native-gesture-handler` + `react-native-reanimated`).
  - Instant switching between **Original Leaf Photo** and **Grad-CAM Lesion Heatmap** (`Red = High Attention`, `Yellow = Early Stress`, `Blue = Healthy`).
  - Automatic on-demand Grad-CAM generation (`/api/v1/explainability/gradcam`) if an older saved scan lacks a stored heatmap URL.

### 3. 📄 PDF Advisory Reports with Photos (Save & Share Anywhere)
- **On-Device Binary A4 PDF Generator (`reportPdfService.ts`)**: Generates standards-compliant PDF 1.4 diagnostic reports embedding **both the Original Crop Photo and Grad-CAM Lesion Heatmap** alongside farmer metadata, ML confidence, lesion severity percentage, organic/chemical/cultural/safety recommendations, and Kisan Call Centre Helpline (`1800-180-1551`).
- **Auto-Create Before Save or Share (`reportStore.ts`)**: Clicking **Save PDF** or **Share PDF** on Reports (`reports/index.tsx`), Results (`diagnosis/results.tsx`), Previous Result Details (`diagnosis/[id].tsx`), or Treatment Plans (`recommendations/[id].tsx`) automatically creates the PDF if missing and reuses it if already created.
- **Save to Device & Universal Share**: Save directly into device folders (Android `Downloads` via Storage Access Framework / iOS Files) or share the `.pdf` attachment via the native OS share sheet across **WhatsApp, Gmail, Telegram, Drive, and all installed apps**.

### 4. 🔐 Firebase Authentication, Firestore Sync & Complete Cloud Delete
- **Firebase Auth**: Email or Mobile Number + Password sign-in, farmer account creation, password reset (`forgot-password.tsx`), and Firebase ID token / JWT verification (`firebase_auth_service.py`).
- **Firestore Owner-Scoped Security Rules (`firestore.rules`)**: Synchronizes `users`, `diagnoses`, `chats`, and `reports` collections strictly per authenticated farmer UID.
- **Cloudinary Media CDN + Full Deletion**: Uploads crop scans (`Agrivision/crop-scans`) and Grad-CAM heatmaps (`Agrivision/explainability`) to Cloudinary; deleting a scan (`POST /api/v1/diagnosis/{id}/delete`) removes the record from local storage, SQLite/PostgreSQL, Firestore, and destroys both Cloudinary images via signed `destroy` requests.

### 5. ⛅ Live GPS Weather, Insights Analytics & Field Tools
- **GPS + Open-Meteo Weather (`weather_service.py`)**: Real-time temperature, humidity, rainfall, wind speed, and spraying safety advisories localized from device GPS (`expo-location`) with district fallback.
- **Live Farm Insights (`(tabs)/insights.tsx`)**: Health score ring, scan trends, and pathogen frequency charts computed strictly from live Firebase-synced scans (`react-native-chart-kit`).
- **Pest Scanner (`pest/index.tsx`)**: Colorimetric insect/cluster detection via `/api/v1/pest/detect` with bounding-box counts and organic/chemical/biological management guidance.
- **Harvest Yield Forecaster (`yield/index.tsx`)**: Predicts Quintals/acre and estimated INR harvest value via `/api/v1/yield/predict` (`XGBoost` / `Random Forest` + agronomic benchmarks).
- **24x7 Kisan Advisor (`assistant/index.tsx`)**: Multilingual agricultural chat powered by `/api/v1/assistant/chat` (`Gemini` / `OpenAI` with ICAR fallback guardrails) and saved to Firestore `chats`.
- **ICAR Knowledge Hub & Scan Archive**: Offline-ready ICAR agronomy articles (`diseases`, `pests`, `fertilizers`, `irrigation`, `schemes`) and searchable, filterable scan archive (`archive/index.tsx`).
- **Farmer-First UI**: Outdoor-contrast emerald/warm-field palette in Light & Dark modes with a spring-animated floating pill bottom bar (`PillTabBar.tsx`).

---

## 🏗️ System Architecture

```mermaid
flowchart TD
    subgraph MobileApp ["Mobile App (Expo SDK 58 / React Native 0.88)"]
        AUTH["Firebase Auth<br/>(Login / Signup / Reset)"]
        UI["Farmer UI & Reanimated Scanner<br/>Zoomable Viewer & PDF Builder"]
        STORE["Zustand Stores<br/>(Auth, Diagnosis, Reports)"]
    end

    subgraph BackendAPI ["Backend API (FastAPI + Python 3.11)"]
        GW["/api/v1 Routers"]
        LEAF["PlantLeafDetector<br/>(ExG, YCrCb, Semantic Check)"]
        CLF["133-Class Sarox RepViT ONNX<br/>+ NVIDIA Vision Engine"]
        MODS["Severity CV | Grad-CAM | Pest CV<br/>XGBoost/RF Yield | Kisan Assistant"]
    end

    subgraph CloudInfra ["Cloud Infrastructure (Voroa, Firebase, Cloudinary)"]
        CLD["Cloudinary CDN<br/>(crop-scans & explainability)"]
        FS["Firebase Firestore<br/>(users, diagnoses, chats, reports)"]
        METEO["Open-Meteo Weather API"]
    end

    AUTH --> FS
    UI --> STORE
    STORE --> GW
    GW --> LEAF
    LEAF -- "Non-Plant Image" --> UI
    LEAF -- "Valid Plant" --> CLF & MODS
    CLF & MODS --> CLD & FS
    CLD & FS --> UI
    METEO --> GW
```

---

## 🧠 Inference & ML Suite Summary

| Component | Engine / Method | Location | Task |
|---|---|---|---|
| **Plant & Leaf Validator** | OpenCV ExG/NExG + `YCrCb` skin filter + optional MobileNetV2 | [leaf_detector.py](backend/app/ml/disease/leaf_detector.py) | Pre-scan botanical validation |
| **133-Class Disease Model** | Sarox RepViT-M0.9 (`model.onnx`, ONNX Runtime) | [sarox_vision_service.py](backend/app/services/sarox_vision_service.py) | Leaf, fruit & stem disease classification |
| **Multimodal Vision Engine** | NVIDIA NIM Vision (`NvidiaVisionService`) | [nvidia_vision_service.py](backend/app/services/nvidia_vision_service.py) | Visual pathology + localized treatments |
| **Severity Analyzer** | HSV/RGB chlorophyll vs. necrotic segmentation | [analyzer.py](backend/app/ml/severity/analyzer.py) | Affected leaf area % & urgency |
| **Grad-CAM Explainability** | Saliency & class activation heatmap generator | [gradcam.py](backend/app/ml/explainability/gradcam.py) | Lesion hotspot visualization |
| **Pest Detector** | Colorimetric spot & insect cluster detection | [detector.py](backend/app/ml/pest/detector.py) | Pest detection & count estimation |
| **Yield Predictor** | XGBoost / Random Forest + ICAR agronomic baselines | [predictor.py](backend/app/ml/yield_model/predictor.py) | Yield & revenue projection |

---

## 📂 Project Structure

```
Agrivision-AI/
├── backend/
│   ├── app/
│   │   ├── api/routes/          # auth, users, diagnosis, ensemble, pest_detection,
│   │   │                        # severity, explainability, yield_prediction,
│   │   │                        # recommendations, knowledge, assistant, reports,
│   │   │                        # language, weather, health
│   │   ├── core/                # config.py, database.py, security.py
│   │   ├── ml/                  # leaf_detector, classifier, ensemble, gradcam,
│   │   │                        # pest detector, severity analyzer, yield predictor,
│   │   │                        # weights/sarox_agridetect/model.onnx
│   │   ├── services/            # diagnosis_service, sarox_vision_service,
│   │   │                        # nvidia_vision_service, firebase_auth_service,
│   │   │                        # firestore_service, storage_service (Cloudinary),
│   │   │                        # weather_service, assistant_service, report_service
│   │   ├── models/, schemas/, repositories/, tests/
│   ├── Dockerfile, Procfile, nixpacks.toml, requirements.txt
├── mobile/
│   ├── app/
│   │   ├── (auth)/              # welcome, login, register, forgot-password
│   │   ├── (tabs)/              # index (Home), diagnose, insights, knowledge, profile
│   │   ├── diagnosis/           # camera, preview, results, [id]
│   │   ├── archive/, assistant/, ensemble/, explainability/,
│   │   │   pest/, recommendations/[id], reports/, settings/, severity/, yield/
│   ├── src/
│   │   ├── components/          # PillTabBar, MlAnalyzingOverlay, ZoomableImageModal,
│   │   │                        # ResultCard, DiagnosisCard, WeatherCard, QuickActions, UI
│   │   ├── services/            # api, authService, diagnosisService, firebase,
│   │   │                        # pestService, yieldService, assistantService,
│   │   │                        # weatherService, reportPdfService
│   │   ├── store/               # authStore, diagnosisStore, reportStore, themeStore, languageStore
│   │   ├── i18n/                # Locales: en, mr, hi
│   │   └── theme/               # Farmer-first outdoor colors, shadows, typography
│   └── package.json, app.json, LICENSE
├── ml/                          # Offline training & evaluation scripts (`ml/training/`, `ml/models/weights/`)
├── docs/                        # Architecture, schema & deployment references
├── Tomato Leaf/                 # Sample tomato leaf test images (bacterial spot, leaf mold, powdery mildew)
├── firestore.rules, storage.rules, firebase.json
└── Agrivision-AI-Plus-v1.0.1.apk
```

---

## 🚀 Quick Start Guide

### Prerequisites
- **Python:** 3.11+
- **Node.js:** 18+ & npm
- **Expo Dev Client / Expo Go** (for development) or Android APK from [Releases v1.0.1](https://github.com/Pranav77722/Agrivision-AI/releases/tag/v1.0.1)

### 1. Backend Setup (`backend/`)

```bash
cd backend
python -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Configure backend/.env (Cloudinary, Firebase Admin, NVIDIA NIM / LLM keys, DB URL)
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

API interactive docs: `http://localhost:8000/api/v1/docs` | Healthcheck: `http://localhost:8000/api/v1/health`

### 2. Mobile App Setup (`mobile/`)

```bash
cd mobile
npm install

# Configure mobile/.env (EXPO_PUBLIC_API_URL, EXPO_PUBLIC_FIREBASE_*, EXPO_PUBLIC_CLOUDINARY_*)
npx expo start --go --clear
```

### 3. Build Standalone Android Release APK

```bash
cd mobile/android
./gradlew assembleRelease --no-daemon
# Output: mobile/android/app/build/outputs/apk/release/app-release.apk
```

---

## 🍅 Tomato Leaf Disease Reference & Test Images

Field pathology notes and reference imagery for **Tomato leaf diseases** documented by **[Purdue University Agriculture — Southwest Purdue Agricultural Program (SWPAP)](https://ag.purdue.edu/department/arge/swpap/tomato-diseases.html)** (reference source: [`tomato-diseases.html`](https://ag.purdue.edu/department/arge/swpap/tomato-diseases.html)).

### Sample Test Images (`Tomato Leaf/`)

Three Purdue reference leaf disease images are bundled in [`Tomato Leaf/`](Tomato%20Leaf/) for testing the scanner and leaf pathology pipeline:

<table>
  <tr>
    <td align="center" width="33%">
      <a href="Tomato%20Leaf/bacterial-spot-of-tomato-1.jpg">
        <img src="Tomato%20Leaf/bacterial-spot-of-tomato-1.jpg" width="240" alt="Bacterial spot of tomato leaf" />
      </a>
      <br />
      <strong>Bacterial Spot</strong><br />
      <a href="Tomato%20Leaf/bacterial-spot-of-tomato-1.jpg"><code>bacterial-spot-of-tomato-1.jpg</code></a>
      <br /><sub>Small dark necrotic lesions with coalescing yellow chlorosis</sub>
    </td>
    <td align="center" width="33%">
      <a href="Tomato%20Leaf/cercospora-leaf-mold-1.jpg">
        <img src="Tomato%20Leaf/cercospora-leaf-mold-1.jpg" width="240" alt="Cercospora leaf mold of tomato leaf" />
      </a>
      <br />
      <strong>Cercospora Leaf Mold</strong><br />
      <a href="Tomato%20Leaf/cercospora-leaf-mold-1.jpg"><code>cercospora-leaf-mold-1.jpg</code></a>
      <br /><sub>Larger chlorotic-to-necrotic lesions with diffuse yellow margins</sub>
    </td>
    <td align="center" width="33%">
      <a href="Tomato%20Leaf/powdery-mildew-of-tomato-7.jpg">
        <img src="Tomato%20Leaf/powdery-mildew-of-tomato-7.jpg" width="240" alt="Powdery mildew of tomato leaf" />
      </a>
      <br />
      <strong>Powdery Mildew</strong><br />
      <a href="Tomato%20Leaf/powdery-mildew-of-tomato-7.jpg"><code>powdery-mildew-of-tomato-7.jpg</code></a>
      <br /><sub>White talc-like fungal colonies across upper leaf surfaces</sub>
    </td>
  </tr>
</table>

### Tomato Foliar Disease Diagnostic Guide (Purdue SWPAP)

| Disease | Key Foliar & Diagnostic Symptoms | Typical Environment / Notes |
|---|---|---|
| **Bacterial Spot** | Water-soaked dark lesions; leaf chlorosis develops when multiple lesions occur close together (*Xanthomonas perforans* can perforate leaves); scab-like fruit lesions | Field tomatoes; copper resistance is a major management factor |
| **Bacterial Speck** | Small leaf lesions each surrounded by a distinct chlorotic halo; smaller fruit lesions than bacterial spot | Prefers cooler weather than bacterial spot; often early-season in fields |
| **Bacterial Canker** | Marginal leaf necrosis and chlorosis ("firing"); systemic internal vascular discoloration in lower stems; optional bird's-eye spots on fruit | Field and greenhouse tomatoes; causes severe stunting in greenhouses |
| **Cercospora Leaf Mold** | Relatively large chlorotic lesions with diffuse margins that turn necrotic; **dark or black sporulation** on leaf underside | Increasingly frequent in high tunnels (tropical/subtropical origin) |
| **Leaf Mold** | Chlorotic upper-leaf lesions with indistinct borders paired with **olive-green sporulation** on the leaf underside | Primarily greenhouse and high tunnel production |
| **Powdery Mildew** | White, talc-like fungal lesions across leaves, stems, and flower sepals | More common in greenhouses or high tunnels than open fields |
| **Early Blight** | Concentric **ring / bull's-eye lesions** (often restricted by veins and cracked) appearing first on older lower leaves, plus petiole lesions | Very common in open fields; plants appear to decline from the ground up |
| **Septoria Leaf Spot** | Medium-brown circular lesions on older lower leaves with gray centers, chlorotic margins, and tiny **dark pycnidia** visible in lesion centers (10× hand lens) | Very common field tomato disease |
| **Late Blight** | Rapidly expanding necrotic leaf lesions ringed with a **white cast / white sporulation**; soft brown lesions on fruit | Spreads quickly when present; requires rapid targeted fungicide action |
| **Gray Mold** | Light-brown or gray leaf lesions (often on leaf margins, sometimes with rings) covered by **gray mold sporulation**; dark stem lesions; "ghost lesions" on fruit | Common in humid high tunnels and greenhouses |
| **Target Spot** | Concentric ring-structured lesions on foliage | Less common; causal fungus can affect multiple crops |
| **Tomato Spotted Wilt Virus (TSWV)** | Necrotic ring-spot leaf lesions, chlorosis, plant stunting/wilting, and discolored fruit | Transmitted by **thrips**; often linked to growing tomatoes near ornamental flower plugs |

<details>
<summary>Other Tomato Disorders &amp; Non-Foliar Lookalikes Listed in Purdue SWPAP</summary>

- **Stem & Soilborne Fungal Diseases:** **Fusarium wilt** (one-sided wilt and higher stem vascular discoloration), **Fusarium crown & root rot** (whole-plant wilt, stem-base canker, lower 1–2 in. vascular discoloration), **Southern blight** (sudden wilt with soil-line lesions bearing light-to-dark brown sclerotia), **White mold / Timber rot** (dry brittle stems with dark irregular sclerotia and white mold, common in greenhouses), **Pith necrosis** (dark irregular stem lesions and chambered pith).
- **Fruit Diseases:** **Anthracnose** (sunken lesions with orange sporulation on overripe fruit near soil), **Buckeye rot** (dark concentric necrosis on processing tomato fruit).
- **Non-Infectious / Abiotic Disorders:** **Blossom-end rot** (leathery brown lesion at fruit base), **Ethylene phytotoxicity** (branch epinasty from faulty greenhouse heaters), **Intumescence** (bumpy leaf/underside growths in greenhouses or growth chambers), **Leaf roll** (stress or varietal trait), **Walnut allelopathy** (wilting near black walnut tree roots), **Zippering** (fruit surface scar caused by adhering flower parts).

</details>

---

## 🌐 Supported Languages

| Language | Code | Native Name | Status |
|---|---|---|---|
| English | `en` | English | Complete |
| Marathi | `mr` | मराठी | Complete |
| Hindi | `hi` | हिंदी | Complete |

---

## 🛡️ License

Licensed under the MIT License — see [mobile/LICENSE](mobile/LICENSE) for details.
