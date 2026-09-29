import { useEffect, useMemo, useState } from "react";
import { Share2, Download, Copy, X, MessageCircle } from "lucide-react";

// ─── helpers ────────────────────────────────────────────────────────────────

const STATUS_LABEL = {
  rxnorm: "RxNorm verified",
  known: "Known medicine",
  unverified: "Not verified",
};

const STATUS_COLOR = {
  rxnorm: "#16a34a",
  known: "#2563eb",
  unverified: "#dc2626",
};

const DISCLAIMER =
  "Simplified from a prescription photo by MediDocker. Always follow your doctor's instructions.";

const confidenceColor = (c) =>
  c >= 80 ? "#16a34a" : c >= 60 ? "#d97706" : "#dc2626";

const titleFor = (m) =>
  `${m.name}${m.dosage ? ` (${m.dosage})` : ""}`;

/** Plain-text version for WhatsApp / SMS / clipboard. */
export const prescriptionToText = (title, medicines, confidence, date) => {
  const lines = [
    `💊 ${title}`,
    `Simplified prescription · ${date}`,
    "",
  ];

  medicines.forEach((m, i) => {
    lines.push(`${i + 1}. ${titleFor(m)}`);
    if (m.genericName && m.genericName.toLowerCase() !== m.name.toLowerCase()) {
      lines.push(`   Contains: ${m.genericName}`);
    }
    lines.push(`   For: ${m.purpose}`);
    if (m.warning) lines.push(`   ⚠ ${m.warning}`);
    lines.push(`   ${STATUS_LABEL[m.status] || "Not verified"} · ${Math.round(m.confidence || 0)}% confidence`);
    lines.push("");
  });

  if (confidence != null) lines.push(`Overall confidence: ${Math.round(confidence)}%`);
  lines.push(DISCLAIMER);
  return lines.join("\n");
};

// ─── canvas image (no extra libraries) ──────────────────────────────────────

const W = 1080;
const PAD = 56;
const FONT = "Segoe UI, Roboto, Helvetica, Arial, sans-serif";

const wrap = (ctx, text, maxWidth) => {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  words.forEach((w) => {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  });
  if (line) lines.push(line);
  return lines;
};

/** Draws the card; returns total height. Pass draw=false to only measure. */
const paint = (ctx, { title, medicines, confidence, date }, draw) => {
  const inner = W - PAD * 2;
  let y = 0;

  // header band
  if (draw) {
    const g = ctx.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, "#2563eb");
    g.addColorStop(1, "#06b6d4");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 190);
    ctx.fillStyle = "#ffffff";
    ctx.font = `600 26px ${FONT}`;
    ctx.fillText("MediDocker · Simplified Prescription", PAD, 62);
    ctx.font = `700 44px ${FONT}`;
    ctx.fillText(wrap(ctx, title, inner)[0] || "Prescription", PAD, 120);
    ctx.font = `400 24px ${FONT}`;
    ctx.fillText(
      `${date}${confidence != null ? `  ·  Overall confidence ${Math.round(confidence)}%` : ""}`,
      PAD,
      162
    );
  }
  y = 190 + 36;

  medicines.forEach((m, i) => {
    const boxTop = y;
    const textX = PAD + 28;
    const textW = inner - 56;
    let cy = boxTop + 50;

    ctx.font = `700 32px ${FONT}`;
    const nameLines = wrap(ctx, `${i + 1}. ${titleFor(m)}`, textW - 190);
    if (draw) {
      ctx.fillStyle = "#0f172a";
      nameLines.forEach((l, k) => ctx.fillText(l, textX, cy + k * 40));
    }
    cy += nameLines.length * 40;

    if (m.genericName && m.genericName.toLowerCase() !== m.name.toLowerCase()) {
      ctx.font = `italic 400 24px ${FONT}`;
      const gl = wrap(ctx, `Contains: ${m.genericName}`, textW);
      if (draw) {
        ctx.fillStyle = "#475569";
        gl.forEach((l, k) => ctx.fillText(l, textX, cy + k * 32));
      }
      cy += gl.length * 32 + 6;
    }

    ctx.font = `400 26px ${FONT}`;
    const pl = wrap(ctx, `For: ${m.purpose}`, textW);
    if (draw) {
      ctx.fillStyle = "#1e293b";
      pl.forEach((l, k) => ctx.fillText(l, textX, cy + 6 + k * 34));
    }
    cy += pl.length * 34 + 10;

    if (m.warning) {
      ctx.font = `400 24px ${FONT}`;
      const wl = wrap(ctx, `⚠ ${m.warning}`, textW - 24);
      const wh = wl.length * 32 + 24;
      if (draw) {
        ctx.fillStyle = "#fef3c7";
        ctx.fillRect(textX - 4, cy, textW + 8, wh);
        ctx.fillStyle = "#92400e";
        wl.forEach((l, k) => ctx.fillText(l, textX + 10, cy + 34 + k * 32));
      }
      cy += wh + 8;
    }

    const boxH = cy - boxTop + 22;

    if (draw) {
      // card outline + status badge (drawn last so it sits on top)
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 2;
      ctx.strokeRect(PAD, boxTop, inner, boxH);
      ctx.fillStyle = STATUS_COLOR[m.status] || "#dc2626";
      ctx.fillRect(PAD, boxTop, 8, boxH);

      ctx.font = `600 22px ${FONT}`;
      const badge = `${STATUS_LABEL[m.status] || "Not verified"} · ${Math.round(m.confidence || 0)}%`;
      const bw = ctx.measureText(badge).width + 28;
      ctx.fillStyle = STATUS_COLOR[m.status] || "#dc2626";
      ctx.fillRect(W - PAD - bw - 20, boxTop + 20, bw, 38);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(badge, W - PAD - bw - 6, boxTop + 47);
    }

    y = boxTop + boxH + 22;
  });

  // footer
  ctx.font = `400 22px ${FONT}`;
  const fl = wrap(ctx, DISCLAIMER, inner);
  if (draw) {
    ctx.fillStyle = "#64748b";
    fl.forEach((l, k) => ctx.fillText(l, PAD, y + 20 + k * 30));
  }
  return y + 20 + fl.length * 30 + 30;
};

const renderCardImage = (data) =>
  new Promise((resolve) => {
    const canvas = document.createElement("canvas");
    const measure = canvas.getContext("2d");
    const height = paint(measure, data, false);
    canvas.width = W;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, height);
    paint(ctx, data, true);
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });

// ─── component ──────────────────────────────────────────────────────────────

export default function PrescriptionShareCard({
  title,
  medicines,
  confidence,
  onClose,
  darkMode,
}) {
  const [imageUrl, setImageUrl] = useState(null);
  const [blob, setBlob] = useState(null);
  const [notice, setNotice] = useState("");

  const date = useMemo(
    () =>
      new Date().toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      }),
    []
  );

  const data = useMemo(
    () => ({ title: title || "Prescription", medicines, confidence, date }),
    [title, medicines, confidence, date]
  );

  const text = useMemo(
    () => prescriptionToText(data.title, medicines, confidence, date),
    [data.title, medicines, confidence, date]
  );

  const fileName = `${data.title.replace(/[^\w-]+/g, "_")}_prescription.png`;

  useEffect(() => {
    let url;
    renderCardImage(data).then((b) => {
      setBlob(b);
      url = URL.createObjectURL(b);
      setImageUrl(url);
    });
    return () => url && URL.revokeObjectURL(url);
  }, [data]);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 2500);
  };

  const handleShare = async () => {
    try {
      const file = blob && new File([blob], fileName, { type: "image/png" });
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: data.title, text });
      } else if (navigator.share) {
        await navigator.share({ title: data.title, text });
      } else {
        await navigator.clipboard.writeText(text);
        flash("Sharing isn't supported here - text copied instead");
      }
    } catch (err) {
      if (err?.name !== "AbortError") flash("Could not share");
    }
  };

  const handleDownload = () => {
    if (!imageUrl) return;
    const a = document.createElement("a");
    a.href = imageUrl;
    a.download = fileName;
    a.click();
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      flash("Copied to clipboard");
    } catch {
      flash("Could not copy");
    }
  };

  const handleWhatsApp = () => {
    window.open(
      `https://wa.me/?text=${encodeURIComponent(text)}`,
      "_blank",
      "noopener"
    );
  };

  const btn = (bg) => ({
    border: "none",
    borderRadius: 10,
    padding: "10px 16px",
    color: "#fff",
    fontWeight: 600,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: 6,
    background: bg,
  });

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.7)",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: darkMode ? "#111827" : "#ffffff",
          borderRadius: 20,
          padding: 20,
          width: "min(560px, 100%)",
          maxHeight: "92vh",
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: darkMode ? "#f1f5f9" : "#0f172a" }}>
            Share prescription card
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
          >
            <X size={20} />
          </button>
        </div>

        <div
          style={{
            overflowY: "auto",
            borderRadius: 12,
            border: "1px solid #e2e8f0",
            background: "#f8fafc",
            minHeight: 200,
          }}
        >
          {imageUrl ? (
            <img src={imageUrl} alt="Prescription card" style={{ width: "100%", display: "block" }} />
          ) : (
            <div style={{ padding: 40, textAlign: "center", color: "#64748b" }}>Preparing card…</div>
          )}
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button onClick={handleShare} style={btn("linear-gradient(135deg,#2563eb,#06b6d4)")}>
            <Share2 size={15} /> Share
          </button>
          <button onClick={handleWhatsApp} style={btn("linear-gradient(135deg,#16a34a,#22c55e)")}>
            <MessageCircle size={15} /> WhatsApp
          </button>
          <button onClick={handleDownload} style={btn("linear-gradient(135deg,#7c3aed,#6366f1)")}>
            <Download size={15} /> Download image
          </button>
          <button onClick={handleCopy} style={btn("linear-gradient(135deg,#64748b,#475569)")}>
            <Copy size={15} /> Copy text
          </button>
        </div>

        {notice && <div style={{ fontSize: 13, color: "#16a34a" }}>{notice}</div>}
      </div>
    </div>
  );
}
