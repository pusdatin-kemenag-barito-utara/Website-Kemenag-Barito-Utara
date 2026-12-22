import { getPocketBaseFileUrl } from "./pocketbase/client";

export const PMPZI_AREAS = [
  "Umum",
  "01 - Manajemen Perubahan",
  "02 - Penataan Tatalaksana",
  "03 - Penataan SDM",
  "04 - Penguatan Akuntabilitas",
  "05 - Penguatan Pengawasan",
  "06 - Pelayanan Publik",
];

export const PMPZI_BERITA_CATEGORIES = [
  "Manajemen Perubahan",
  "Pelayanan Publik",
  "Anti-Gratifikasi",
  "Reformasi Birokrasi",
];

export const PMPZI_VIDEO_CATEGORIES = [
  "Profil ZI",
  "Sosialisasi 5S",
  "Anti-Gratifikasi",
  "Digitalisasi PTSP",
];

const CATEGORY_BADGE_MAP = {
  "Manajemen Perubahan": "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  "Profil ZI": "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300",
  "Pelayanan Publik": "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  "Sosialisasi 5S": "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300",
  "Anti-Gratifikasi": "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300",
  "Reformasi Birokrasi": "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
  "Digitalisasi PTSP": "bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300",
};

export function getPmpziBadgeColor(category = "") {
  return (
    CATEGORY_BADGE_MAP[String(category || "").trim()] ||
    "bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
  );
}

export function extractYoutubeId(raw = "") {
  const str = String(raw || "").trim();
  if (!str) return "";
  const regExp =
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,15})/;
  const match = str.match(regExp);
  if (match && match[1]) return match[1];
  if (/^[A-Za-z0-9_-]{6,15}$/.test(str)) return str;
  return "";
}

export function slugifyPmpzi(text = "") {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function formatPmpziDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function toDateInputValue(value) {
  if (!value) {
    const now = new Date();
    return now.toISOString().slice(0, 10);
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return "";
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(2)} MB`;
}

export function stripHtml(html = "") {
  return String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolvePmpziDokumen(record) {
  if (!record) return null;
  const fileUrl = record.document_file
    ? getPocketBaseFileUrl(record, record.document_file)
    : record.file_url || "";
  return {
    ...record,
    title: String(record.title || "").trim(),
    number: String(record.document_number || "").trim() || "Dokumen ZI",
    document_number: String(record.document_number || "").trim(),
    area: String(record.area || "Umum").trim(),
    year: Number(record.year) || new Date().getFullYear(),
    description: String(record.description || "").trim(),
    fileUrl,
    file_url: fileUrl,
    file_name: String(record.file_name || record.document_file || "").trim(),
    file_size: Number(record.file_size || 0),
    is_published: Boolean(record.is_published),
    sort_order: Number(record.sort_order || 0),
  };
}

export function resolvePmpziBerita(record) {
  if (!record) return null;
  const coverUrl = record.cover_file
    ? getPocketBaseFileUrl(record, record.cover_file)
    : record.cover_image || "";
  const category = String(record.category || "Manajemen Perubahan").trim();
  const dateSource = record.published_at || record.created;
  return {
    ...record,
    title: String(record.title || "").trim(),
    slug: String(record.slug || "").trim(),
    category,
    author: String(record.author || "Humas Kemenag Barut").trim(),
    excerpt: String(record.excerpt || "").trim(),
    content: String(record.content || ""),
    coverUrl,
    cover_image: coverUrl,
    date: formatPmpziDate(dateSource),
    published_at: dateSource || "",
    views: Number(record.views || 0),
    badgeColor: getPmpziBadgeColor(category),
    is_published: Boolean(record.is_published),
    sort_order: Number(record.sort_order || 0),
  };
}

export function resolvePmpziVideo(record) {
  if (!record) return null;
  const youtubeId = extractYoutubeId(record.youtube_id || "");
  const videoFileUrl = record.video_file
    ? getPocketBaseFileUrl(record, record.video_file)
    : "";
  const thumbnailUrl = record.thumbnail_file
    ? getPocketBaseFileUrl(record, record.thumbnail_file)
    : record.thumbnail_url ||
      (youtubeId ? `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg` : "");
  const category = String(record.category || "Profil ZI").trim();
  const dateSource = record.published_at || record.created;
  return {
    ...record,
    title: String(record.title || "").trim(),
    category,
    description: String(record.description || "").trim(),
    youtube_id: youtubeId,
    youtubeId,
    videoFileUrl,
    videoType: videoFileUrl ? "upload" : youtubeId ? "youtube" : "none",
    embedUrl: youtubeId
      ? `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`
      : "",
    thumbnailUrl,
    thumbnail_url: thumbnailUrl,
    duration: String(record.duration || "").trim() || "-",
    date: formatPmpziDate(dateSource),
    published_at: dateSource || "",
    views: Number(record.views || 0),
    badgeColor: getPmpziBadgeColor(category),
    is_published: Boolean(record.is_published),
    sort_order: Number(record.sort_order || 0),
  };
}
