/* =========================================================================
   SmartEmotion AI — script.js
   Semua logika JavaScript website, disusun per-bagian dengan komentar
   agar mudah dipelajari oleh pemula.
   ========================================================================= */

/* -------------------------------------------------------------------------
   1. KONFIGURASI
   Ganti MODEL_URL jika Anda ingin memakai model Teachable Machine lain.
   Model diambil dari: Export Model -> Upload -> Shareable Link.
   ------------------------------------------------------------------------- */
const CONFIG = {
  MODEL_URL: "https://teachablemachine.withgoogle.com/models/-JK19j04b/",
  CONFIDENCE_UNSURE_THRESHOLD: 55 // di bawah ini dianggap kurang yakin
};

let tmModel = null;
let maxPredictions = 0;

/* -------------------------------------------------------------------------
   2. NAVBAR: sticky style saat scroll + menu mobile + smooth active link
   ------------------------------------------------------------------------- */
const navbar = document.getElementById("navbar");
const navbarToggle = document.getElementById("navbarToggle");
const navbarLinks = document.getElementById("navbarLinks");

window.addEventListener("scroll", () => {
  navbar.classList.toggle("scrolled", window.scrollY > 12);
});

if (navbarToggle) {
  navbarToggle.addEventListener("click", () => navbarLinks.classList.toggle("open"));
}

// Tutup menu mobile otomatis saat salah satu link diklik
document.querySelectorAll(".navbar-links a").forEach((link) => {
  link.addEventListener("click", () => navbarLinks.classList.remove("open"));
});

/* -------------------------------------------------------------------------
   3. TOAST / ALERT NOTIFICATION (untuk error handling yang menarik)
   ------------------------------------------------------------------------- */
function showToast(title, message, type = "info") {
  let container = document.querySelector(".toast-container");
  if (!container) {
    container = document.createElement("div");
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const icons = { error: "⚠️", success: "✅", info: "ℹ️" };
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span>${icons[type] || icons.info}</span>
    <div><strong>${title}</strong><span>${message}</span></div>
  `;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(30px)";
    toast.style.transition = "all 0.3s ease";
    setTimeout(() => toast.remove(), 300);
  }, 4500);
}

/* -------------------------------------------------------------------------
   4. MEMUAT MODEL TEACHABLE MACHINE
   ------------------------------------------------------------------------- */
const loadingOverlay = document.getElementById("loadingOverlay");
const loadingText = document.getElementById("loadingText");

async function initModel() {
  try {
    const modelURL = CONFIG.MODEL_URL + "model.json";
    const metadataURL = CONFIG.MODEL_URL + "metadata.json";

    // tmImage disediakan oleh library teachablemachine-image (lihat index.html)
    tmModel = await tmImage.load(modelURL, metadataURL);
    maxPredictions = tmModel.getTotalClasses();

    loadingOverlay.classList.add("hidden");
    showToast("Model Siap", "Model AI berhasil dimuat. Silakan mulai deteksi ekspresi wajah.", "success");
  } catch (error) {
    // Error handling: model gagal dimuat
    console.error("Gagal memuat model:", error);
    loadingText.textContent = "Model AI gagal dimuat. Periksa koneksi internet Anda.";
    document.querySelector(".ai-spinner").style.display = "none";
    showToast("Model Gagal Dimuat", "Muat ulang halaman setelah memeriksa koneksi internet Anda.", "error");
  }
}

/* -------------------------------------------------------------------------
   5. TAB INPUT: Upload Gambar vs Kamera
   ------------------------------------------------------------------------- */
const tabUploadBtn = document.getElementById("tabUploadBtn");
const tabCameraBtn = document.getElementById("tabCameraBtn");
const uploadSection = document.getElementById("uploadSection");
const cameraSection = document.getElementById("cameraSection");

tabUploadBtn.addEventListener("click", () => {
  tabUploadBtn.classList.add("active");
  tabCameraBtn.classList.remove("active");
  uploadSection.style.display = "block";
  cameraSection.style.display = "none";
  stopCamera();
});

tabCameraBtn.addEventListener("click", () => {
  tabCameraBtn.classList.add("active");
  tabUploadBtn.classList.remove("active");
  cameraSection.style.display = "block";
  uploadSection.style.display = "none";
});

/* -------------------------------------------------------------------------
   6. UPLOAD GAMBAR (drag & drop + validasi format)
   ------------------------------------------------------------------------- */
const dropzone = document.getElementById("dropzone");
const fileInput = document.getElementById("fileInput");
const previewWrap = document.getElementById("previewWrap");
const previewImg = document.getElementById("previewImg");
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/jpg"];
let activeImageSource = null; // menyimpan elemen gambar/video yang akan diprediksi

dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("drag-over"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-over"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("drag-over");
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener("change", (e) => {
  if (e.target.files.length) handleFile(e.target.files[0]);
});

function handleFile(file) {
  if (!ALLOWED_TYPES.includes(file.type)) {
    showToast("Format Tidak Didukung", "Unggah gambar wajah dengan format JPG, JPEG, atau PNG.", "error");
    fileInput.value = "";
    return;
  }
  const reader = new FileReader();
  reader.onload = (e) => {
    previewImg.src = e.target.result;
    previewWrap.style.display = "block";
    dropzone.style.display = "none";
    activeImageSource = previewImg;
    hideResult();
  };
  reader.onerror = () => showToast("Gagal Membaca File", "Terjadi kesalahan saat membaca gambar.", "error");
  reader.readAsDataURL(file);
}

document.getElementById("btnResetUpload").addEventListener("click", () => {
  fileInput.value = "";
  previewImg.src = "";
  previewWrap.style.display = "none";
  dropzone.style.display = "block";
  activeImageSource = null;
  hideResult();
});

/* -------------------------------------------------------------------------
   7. KAMERA LANGSUNG (getUserMedia)
   ------------------------------------------------------------------------- */
const camVideo = document.getElementById("camVideo");
const camPlaceholder = document.getElementById("camPlaceholder");
const liveDot = document.getElementById("liveDot");
const btnStartCam = document.getElementById("btnStartCam");
const btnStopCam = document.getElementById("btnStopCam");
const btnCapture = document.getElementById("btnCapture");
let currentStream = null;

btnStartCam.addEventListener("click", async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    currentStream = stream;
    camVideo.srcObject = stream;
    await camVideo.play();

    camPlaceholder.style.display = "none";
    camVideo.style.display = "block";
    liveDot.classList.add("show");

    btnStartCam.disabled = true;
    btnStopCam.disabled = false;
    btnCapture.disabled = false;
  } catch (error) {
    // Error handling: kamera ditolak pengguna
    if (error.name === "NotAllowedError") {
      showToast("Akses Kamera Ditolak", "Izinkan akses kamera pada browser untuk memakai fitur ini.", "error");
    } else if (error.name === "NotFoundError") {
      showToast("Kamera Tidak Ditemukan", "Perangkat Anda tidak memiliki kamera yang terdeteksi.", "error");
    } else {
      showToast("Gagal Mengaktifkan Kamera", "Terjadi kesalahan saat membuka kamera.", "error");
    }
  }
});

function stopCamera() {
  if (currentStream) {
    currentStream.getTracks().forEach((t) => t.stop());
    currentStream = null;
  }
  camVideo.style.display = "none";
  camPlaceholder.style.display = "flex";
  liveDot.classList.remove("show");
  btnStartCam.disabled = false;
  btnStopCam.disabled = true;
  btnCapture.disabled = true;
}
btnStopCam.addEventListener("click", stopCamera);

// Tombol "Ambil Foto": mengambil satu frame dari video sebagai gambar untuk diprediksi
btnCapture.addEventListener("click", () => {
  activeImageSource = camVideo;
  runPrediction();
});

/* -------------------------------------------------------------------------
   8. PREDIKSI GAMBAR (upload) & RENDER HASIL
   ------------------------------------------------------------------------- */
const btnPredict = document.getElementById("btnPredict");
btnPredict.addEventListener("click", () => {
  if (!activeImageSource) {
    showToast("Belum Ada Gambar", "Unggah gambar wajah terlebih dahulu sebelum memprediksi.", "error");
    return;
  }
  runPrediction();
});

async function runPrediction() {
  if (!tmModel) {
    showToast("Model Belum Siap", "Tunggu hingga model AI selesai dimuat.", "error");
    return;
  }

  btnPredict.disabled = true;
  btnPredict.innerHTML = `<span class="spinner-sm"></span> Menganalisis...`;

  try {
    await new Promise((res) => setTimeout(res, 200)); // beri jeda kecil agar gambar ter-render
    const predictions = await tmModel.predict(activeImageSource);
    displayResult(predictions);
  } catch (error) {
    console.error(error);
    showToast("Prediksi Gagal", "Terjadi kesalahan saat AI menganalisis gambar.", "error");
  } finally {
    btnPredict.disabled = false;
    btnPredict.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> Prediksi Sekarang`;
  }
}

/* -------------------------------------------------------------------------
   9. MENAMPILKAN HASIL PREDIKSI (kategori, confidence, info edukatif)
   ------------------------------------------------------------------------- */
const resultPlaceholder = document.getElementById("resultPlaceholder");
const resultContent = document.getElementById("resultContent");
const resultCategory = document.getElementById("resultCategory");
const resultInfoBox = document.getElementById("resultInfoBox");
const resultInfoText = document.getElementById("resultInfoText");
const progressFill = document.getElementById("progressFill");
const classBreakdown = document.getElementById("classBreakdown");
const fgRing = document.getElementById("fgRing");
const cpValue = document.getElementById("cpValue");

const RADIUS = 55;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function displayResult(predictions) {
  const sorted = [...predictions].sort((a, b) => b.probability - a.probability);
  const top = sorted[0];
  const confidence = (top.probability * 100).toFixed(1);
  const isSmile = /senyum|smile|happy/i.test(top.className);
  const isAngry = /marah|angry|anger/i.test(top.className);

  // Kategori + emoji
  const emoji = isSmile ? "😊" : isAngry ? "😠" : "🙂";
  resultCategory.innerHTML = `<span class="emoji">${emoji}</span>${escapeHTML(top.className)}`;

  // Progress bar linear
  progressFill.style.width = `${confidence}%`;

  // Circular percentage (SVG stroke-dashoffset)
  const offset = CIRCUMFERENCE - (confidence / 100) * CIRCUMFERENCE;
  fgRing.style.strokeDasharray = `${CIRCUMFERENCE}`;
  fgRing.style.strokeDashoffset = `${CIRCUMFERENCE}`;
  // requestAnimationFrame agar transisi animasi dari 0 -> nilai benar-benar terlihat
  requestAnimationFrame(() => { fgRing.style.strokeDashoffset = `${offset}`; });
  cpValue.textContent = `${confidence}%`;

  // Kotak informasi edukatif berdasarkan kategori
  resultInfoBox.classList.toggle("angry", isAngry);
  if (isSmile) {
    resultInfoText.textContent =
      "Berdasarkan model AI, gambar lebih sesuai dengan kategori Ekspresi Senyum. Hasil ini merupakan klasifikasi berbasis gambar dan tidak dapat digunakan untuk menyimpulkan kondisi emosional seseorang secara pasti.";
  } else if (isAngry) {
    resultInfoText.textContent =
      "Berdasarkan model AI, gambar lebih sesuai dengan kategori Ekspresi Marah. Hasil ini hanya berdasarkan analisis citra oleh model AI dan tidak dapat dijadikan dasar untuk menilai keadaan emosional seseorang secara keseluruhan.";
  } else {
    resultInfoText.textContent =
      `Berdasarkan model AI, gambar paling sesuai dengan kategori "${top.className}". Hasil ini merupakan klasifikasi berbasis gambar dan bukan penilaian psikologis.`;
  }

  // Rincian confidence tiap kelas
  classBreakdown.innerHTML = sorted
    .map((p) => {
      const pct = (p.probability * 100).toFixed(1);
      return `
        <div class="cb-row">
          <div class="cb-row-top">
            <span class="label">${escapeHTML(p.className)}</span>
            <span class="value">${pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width:${pct}%; background:${p === top ? "linear-gradient(90deg, var(--navy), var(--sky))" : "#CBD5E1"};"></div>
          </div>
        </div>
      `;
    })
    .join("");

  resultPlaceholder.style.display = "none";
  resultContent.classList.add("show");
  resultContent.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function hideResult() {
  resultContent.classList.remove("show");
  resultPlaceholder.style.display = "block";
}

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* -------------------------------------------------------------------------
   10. RIPPLE EFFECT pada tombol (animasi modern saat diklik)
   ------------------------------------------------------------------------- */
document.querySelectorAll(".btn").forEach((btn) => {
  btn.addEventListener("click", function (e) {
    const rect = btn.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    const size = Math.max(rect.width, rect.height);
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 600);
  });
});

/* -------------------------------------------------------------------------
   11. INISIALISASI
   ------------------------------------------------------------------------- */
document.addEventListener("DOMContentLoaded", () => {
  initModel();
  if (window.AOS) AOS.init({ duration: 700, once: true, offset: 60 });
});

// Matikan kamera otomatis saat pengguna meninggalkan halaman (hemat resource)
window.addEventListener("beforeunload", stopCamera);
