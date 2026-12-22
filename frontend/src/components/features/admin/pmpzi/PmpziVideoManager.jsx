"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Plus,
  Search,
  Video,
  Play,
  Pencil,
  Trash2,
  Upload,
  ChevronUp,
  ChevronDown,
  X,
  CheckCircle2,
  Clock,
  Link2,
  Film,
  Image as ImageIcon,
} from "lucide-react";
import {
  FloatingFeedback,
  DeleteConfirmModal,
  ActionIconButton,
  StatusPill,
  ToggleSwitch,
} from "../slides/SlidesUI";
import { getPocketBase, getPocketBaseFileUrl } from "@/lib/pocketbase/client";
import { readAdminCache, writeAdminCache, bustAdminAndPublicCache } from "@/lib/admin-cache";
import { notifyPmpziUpdated } from "@/hooks/usePmpziRealtime";
import {
  PMPZI_VIDEO_CATEGORIES,
  extractYoutubeId,
  resolvePmpziVideo,
  toDateInputValue,
  formatFileSize,
} from "@/lib/pmpzi";

const CACHE_KEY = "admin_pmpzi_video_v1";
const COLLECTION = "pmpzi_video";
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const MAX_THUMB_BYTES = 5 * 1024 * 1024;

function buildEmptyForm() {
  return {
    sourceMode: "youtube",
    title: "",
    category: PMPZI_VIDEO_CATEGORIES[0],
    description: "",
    youtube_url: "",
    duration: "",
    published_at: toDateInputValue(),
    is_published: true,
    videoFile: null,
    thumbFile: null,
  };
}

export default function PmpziVideoManager() {
  const initialCacheRef = useRef(undefined);
  if (initialCacheRef.current === undefined) {
    initialCacheRef.current = readAdminCache(CACHE_KEY);
  }
  const initialCached = Array.isArray(initialCacheRef.current) ? initialCacheRef.current : null;

  const [items, setItems] = useState(() => initialCached || []);
  const [loading, setLoading] = useState(() => !(initialCached && initialCached.length > 0));
  const hasItemsRef = useRef(Boolean(initialCached && initialCached.length > 0));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [openForm, setOpenForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(buildEmptyForm);
  const [fetchingTitle, setFetchingTitle] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [playVideo, setPlayVideo] = useState(null);
  const [thumbPreview, setThumbPreview] = useState("");
  const videoInputRef = useRef(null);
  const thumbInputRef = useRef(null);

  useEffect(() => {
    hasItemsRef.current = items.length > 0;
  }, [items.length]);

  const fetchItems = useCallback(async () => {
    try {
      if (!hasItemsRef.current) setLoading(true);
      const pb = getPocketBase();
      const records = await pb.collection(COLLECTION).getFullList({
        sort: "sort_order,-published_at",
        requestKey: null,
      });
      const resolved = (records || []).map(resolvePmpziVideo).filter(Boolean);
      setItems(resolved);
      writeAdminCache(CACHE_KEY, resolved);
    } catch (err) {
      if (err?.name === "AbortError" || err?.isAbort) return;
      if (!hasItemsRef.current) {
        setError(err?.message || "Gagal memuat video Zona Integritas.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    return () => {
      if (thumbPreview && thumbPreview.startsWith("blob:")) {
        URL.revokeObjectURL(thumbPreview);
      }
    };
  }, [thumbPreview]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      const matchCat = categoryFilter === "all" || item.category === categoryFilter;
      const matchStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "published"
          ? item.is_published
          : !item.is_published;
      return matchSearch && matchCat && matchStatus;
    });
  }, [items, searchQuery, categoryFilter, statusFilter]);

  const publishedCount = items.filter((i) => i.is_published).length;
  const missingSourceCount = items.filter((i) => i.videoType === "none").length;
  const extractedYoutubeId = useMemo(() => extractYoutubeId(form.youtube_url), [form.youtube_url]);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setForm(buildEmptyForm());
    setThumbPreview("");
    setOpenForm(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setForm({
      sourceMode: item.videoFileUrl ? "upload" : "youtube",
      title: item.title,
      category: item.category || PMPZI_VIDEO_CATEGORIES[0],
      description: item.description,
      youtube_url: item.youtubeId ? `https://www.youtube.com/watch?v=${item.youtubeId}` : "",
      duration: item.duration === "-" ? "" : item.duration,
      published_at: toDateInputValue(item.published_at),
      is_published: Boolean(item.is_published),
      videoFile: null,
      thumbFile: null,
    });
    setThumbPreview(item.thumbnailUrl || "");
    setOpenForm(true);
  };

  const handleYoutubeUrlChange = async (e) => {
    const val = e.target.value;
    setForm((p) => ({ ...p, youtube_url: val }));
    const id = extractYoutubeId(val);
    if (!id) return;
    try {
      setFetchingTitle(true);
      const res = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${id}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.title && !form.title.trim()) {
          setForm((p) => ({ ...p, title: data.title }));
        }
      }
    } catch {
      // silent fallback
    } finally {
      setFetchingTitle(false);
    }
  };

  const handleVideoFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["video/mp4", "video/webm"].includes(file.type) && !/\.(mp4|webm)$/i.test(file.name)) {
      setError("Hanya file video MP4 atau WebM yang diperbolehkan.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setError("Ukuran file video maksimal 50 MB.");
      e.target.value = "";
      return;
    }
    setForm((p) => ({
      ...p,
      videoFile: file,
      title: p.title || file.name.replace(/\.(mp4|webm)$/i, "").replace(/[_-]+/g, " ").trim(),
    }));
  };

  const handleThumbChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Hanya file gambar (JPG, PNG, WebP, GIF) untuk thumbnail.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_THUMB_BYTES) {
      setError("Ukuran gambar thumbnail maksimal 5 MB.");
      e.target.value = "";
      return;
    }
    if (thumbPreview && thumbPreview.startsWith("blob:")) {
      URL.revokeObjectURL(thumbPreview);
    }
    setThumbPreview(URL.createObjectURL(file));
    setForm((p) => ({ ...p, thumbFile: file }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Judul video wajib diisi.");
      return;
    }
    if (form.sourceMode === "youtube" && form.is_published && !extractedYoutubeId) {
      setError("Masukkan tautan YouTube yang valid untuk menayangkan video.");
      return;
    }
    if (form.sourceMode === "upload" && form.is_published && !form.videoFile && !editingItem?.videoFileUrl) {
      setError("Pilih file video MP4/WebM terlebih dahulu.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const pb = getPocketBase();
      const fd = new FormData();
      fd.append("title", form.title.trim());
      fd.append("category", form.category || PMPZI_VIDEO_CATEGORIES[0]);
      fd.append("description", form.description.trim());
      fd.append("duration", form.duration.trim());
      fd.append("is_published", String(Boolean(form.is_published)));
      const dateStr = form.published_at
        ? `${form.published_at} 09:00:00.000Z`
        : new Date().toISOString().replace("T", " ");
      fd.append("published_at", dateStr);

      if (!editingItem) {
        fd.append("sort_order", String(items.length + 1));
        fd.append("views", "0");
      }

      if (form.sourceMode === "youtube") {
        fd.append("youtube_id", extractedYoutubeId || "");
        if (!form.thumbFile && extractedYoutubeId) {
          fd.append("thumbnail_url", `https://img.youtube.com/vi/${extractedYoutubeId}/hqdefault.jpg`);
        }
      } else if (form.videoFile) {
        fd.append("youtube_id", "");
        fd.append("video_file", form.videoFile);
      }

      if (form.thumbFile) {
        fd.append("thumbnail_file", form.thumbFile);
      }

      let record = editingItem
        ? await pb.collection(COLLECTION).update(editingItem.id, fd)
        : await pb.collection(COLLECTION).create(fd);

      if (record?.thumbnail_file && (form.thumbFile || !record.thumbnail_url)) {
        const publicThumb = getPocketBaseFileUrl(record, record.thumbnail_file);
        if (publicThumb) {
          record = await pb.collection(COLLECTION).update(record.id, { thumbnail_url: publicThumb });
        }
      }

      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:video");
      notifyPmpziUpdated(COLLECTION);
      setMessage(editingItem ? "Video ZI berhasil diperbarui." : "Video ZI baru berhasil ditambahkan.");
      setOpenForm(false);
      setEditingItem(null);
      setForm(buildEmptyForm());
      setThumbPreview("");
      fetchItems();
    } catch (err) {
      setError(err?.message || "Gagal menyimpan video ZI.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item) => {
    if (!item.is_published && item.videoType === "none") {
      setError("Isi link YouTube atau upload file video terlebih dahulu sebelum menayangkan.");
      return;
    }
    const nextState = !item.is_published;
    setTogglingId(item.id);
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, is_published: nextState } : it)));
    try {
      const pb = getPocketBase();
      await pb.collection(COLLECTION).update(item.id, { is_published: nextState });
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:video");
      notifyPmpziUpdated(COLLECTION);
      setMessage(nextState ? "Video ZI tayang di halaman publik." : "Video ZI dialihkan ke draft.");
    } catch (err) {
      setError(err?.message || "Gagal mengubah status publikasi.");
      fetchItems();
    } finally {
      setTogglingId(null);
    }
  };

  const handleMove = async (index, direction) => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= filteredItems.length) return;
    const src = filteredItems[index];
    const tgt = filteredItems[targetIndex];
    const idxA = items.findIndex((x) => x.id === src.id);
    const idxB = items.findIndex((x) => x.id === tgt.id);
    if (idxA === -1 || idxB === -1) return;

    const prev = items;
    const reordered = [...items];
    [reordered[idxA], reordered[idxB]] = [reordered[idxB], reordered[idxA]];
    const normalized = reordered.map((it, i) => ({ ...it, sort_order: i + 1 }));
    setItems(normalized);

    try {
      const pb = getPocketBase();
      await Promise.all([
        pb.collection(COLLECTION).update(normalized[idxA].id, { sort_order: normalized[idxA].sort_order }),
        pb.collection(COLLECTION).update(normalized[idxB].id, { sort_order: normalized[idxB].sort_order }),
      ]);
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:video");
      notifyPmpziUpdated(COLLECTION);
      writeAdminCache(CACHE_KEY, normalized);
    } catch (err) {
      setItems(prev);
      setError(err?.message || "Gagal memperbarui urutan video.");
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const pb = getPocketBase();
      await pb.collection(COLLECTION).delete(deletingId);
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:video");
      notifyPmpziUpdated(COLLECTION);
      setMessage("Video ZI berhasil dihapus.");
      setDeletingId(null);
      fetchItems();
    } catch (err) {
      setError(err?.message || "Gagal menghapus video ZI.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="space-y-6">
      <FloatingFeedback
        message={message}
        error={error}
        onClose={() => {
          setMessage("");
          setError("");
        }}
      />

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Video Pembangunan Zona Integritas
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            Tambahkan video melalui tautan YouTube atau upload langsung file MP4/WebM (maks. 50 MB).
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-500 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Video ZI</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Video ZI</p>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{items.length}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
              <Film className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tayang Publik</p>
              <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400 sm:text-3xl">{publishedCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Menunggu URL / File</p>
              <p className={`mt-1 text-2xl font-black sm:text-3xl ${missingSourceCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-white"}`}>
                {missingSourceCount}
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">
              <Video className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul atau deskripsi video..."
              className="w-full rounded-xl border border-slate-200/80 bg-white py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-800 dark:bg-slate-900/80 dark:text-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
          >
            <option value="all">Semua Kategori</option>
            {PMPZI_VIDEO_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-slate-900/80">
          {[
            { id: "all", label: "Semua" },
            { id: "published", label: "Tayang" },
            { id: "draft", label: "Draft" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-wider transition-all ${
                statusFilter === tab.id
                  ? "bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:rounded-3xl">
        {loading ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600" />
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Memuat Video ZI...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center p-8 text-center">
            <Video className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Belum Ada Video ZI
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Klik Tambah Video ZI untuk menautkan video YouTube atau mengunggah MP4/WebM.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
                  <th className="w-16 px-4 py-3.5 text-center">Urut</th>
                  <th className="w-40 px-4 py-3.5">Thumbnail</th>
                  <th className="px-4 py-3.5">Informasi Video</th>
                  <th className="w-36 px-4 py-3.5 text-center">Status</th>
                  <th className="w-36 px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredItems.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5 text-center">
                      <div className="inline-flex flex-col items-center gap-0.5 rounded-xl bg-slate-100/70 p-1 dark:bg-slate-800/60">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, "up")}
                          disabled={idx === 0}
                          className="rounded p-0.5 text-slate-400 hover:text-emerald-600 disabled:opacity-20"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-[11px] font-black text-slate-700 dark:text-slate-200">{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, "down")}
                          disabled={idx === filteredItems.length - 1}
                          className="rounded p-0.5 text-slate-400 hover:text-emerald-600 disabled:opacity-20"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div
                        onClick={() => item.videoType !== "none" && setPlayVideo(item)}
                        className={`relative aspect-video w-32 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 dark:border-slate-700 ${
                          item.videoType !== "none" ? "cursor-pointer group" : ""
                        }`}
                      >
                        {item.thumbnailUrl ? (
                          <img src={item.thumbnailUrl} alt={item.title} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-slate-500">
                            <Film className="h-6 w-6" />
                          </div>
                        )}
                        {item.videoType !== "none" && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/30 opacity-0 transition group-hover:opacity-100">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white">
                              <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
                            </span>
                          </div>
                        )}
                        {item.duration !== "-" && (
                          <span className="absolute bottom-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/80 px-1.5 py-0.5 text-[9px] font-bold text-white">
                            <Clock className="h-2.5 w-2.5 text-emerald-400" />
                            {item.duration}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${item.badgeColor}`}>
                          {item.category}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-[9px] font-black uppercase tracking-wider ${
                            item.videoType === "youtube"
                              ? "bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400"
                              : item.videoType === "upload"
                              ? "bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-400"
                              : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400"
                          }`}
                        >
                          {item.videoType === "youtube"
                            ? "YouTube"
                            : item.videoType === "upload"
                            ? "Upload MP4/WebM"
                            : "Belum Ada Video"}
                        </span>
                        <span className="text-[11px] text-slate-400">{item.date}</span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{item.description}</p>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="inline-flex flex-col items-center gap-1.5">
                        <StatusPill published={item.is_published} />
                        <ToggleSwitch
                          size="sm"
                          checked={item.is_published}
                          disabled={togglingId === item.id}
                          onChange={() => handleTogglePublish(item)}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.videoType !== "none" && (
                          <ActionIconButton title="Putar Video" variant="sky" onClick={() => setPlayVideo(item)}>
                            <Play />
                          </ActionIconButton>
                        )}
                        <ActionIconButton title="Edit Video" onClick={() => handleOpenEdit(item)}>
                          <Pencil />
                        </ActionIconButton>
                        <ActionIconButton title="Hapus Video" variant="danger" onClick={() => setDeletingId(item.id)}>
                          <Trash2 />
                        </ActionIconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Form Modal */}
      {openForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenForm(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {editingItem ? "Edit Video ZI" : "Tambah Video ZI Baru"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Pilih sumber dari tautan YouTube atau upload file video MP4/WebM langsung.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenForm(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              {/* Source Mode Toggle */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, sourceMode: "youtube" }))}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black uppercase tracking-wider transition ${
                    form.sourceMode === "youtube"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                      : "text-slate-500"
                  }`}
                >
                  <Link2 className="h-4 w-4" />
                  <span>Link YouTube</span>
                </button>
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, sourceMode: "upload" }))}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-black uppercase tracking-wider transition ${
                    form.sourceMode === "upload"
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white"
                      : "text-slate-500"
                  }`}
                >
                  <Upload className="h-4 w-4" />
                  <span>Upload MP4 / WebM</span>
                </button>
              </div>

              {form.sourceMode === "youtube" ? (
                <div className="space-y-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                      URL YouTube
                    </label>
                    <input
                      type="text"
                      value={form.youtube_url}
                      onChange={handleYoutubeUrlChange}
                      placeholder="https://www.youtube.com/watch?v=... atau https://youtu.be/..."
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                    {fetchingTitle && (
                      <p className="mt-1 text-[11px] font-bold text-emerald-600">Mengambil judul video otomatis...</p>
                    )}
                  </div>
                  {extractedYoutubeId && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                      <p className="mb-2 text-[10px] font-black uppercase tracking-wider text-slate-400">
                        Pratinjau Thumbnail (ID: <span className="font-mono text-emerald-600">{extractedYoutubeId}</span>)
                      </p>
                      <img
                        src={`https://img.youtube.com/vi/${extractedYoutubeId}/hqdefault.jpg`}
                        alt="Pratinjau"
                        className="aspect-video w-full max-w-sm rounded-xl object-cover"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    File Video MP4 / WebM
                  </label>
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/mp4,video/webm,.mp4,.webm"
                    onChange={handleVideoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-sky-300 bg-sky-50/50 px-4 py-5 text-xs font-bold text-sky-700 transition hover:bg-sky-50 dark:border-sky-800 dark:bg-sky-950/20 dark:text-sky-400"
                  >
                    <Upload className="h-5 w-5" />
                    <span>
                      {form.videoFile
                        ? `${form.videoFile.name} (${formatFileSize(form.videoFile.size)})`
                        : editingItem?.videoFileUrl
                        ? "File video sudah terunggah — klik untuk ganti"
                        : "Pilih file video MP4/WebM (maks. 50 MB)"}
                    </span>
                  </button>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Judul Video <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Masukkan judul video..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Kategori
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-3 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {PMPZI_VIDEO_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Durasi
                  </label>
                  <input
                    type="text"
                    value={form.duration}
                    onChange={(e) => setForm((p) => ({ ...p, duration: e.target.value }))}
                    placeholder="Contoh: 05:42"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Tanggal Publikasi
                  </label>
                  <input
                    type="date"
                    value={form.published_at}
                    onChange={(e) => setForm((p) => ({ ...p, published_at: e.target.value }))}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Thumbnail Kustom (Opsional)
                </label>
                <input
                  ref={thumbInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleThumbChange}
                  className="hidden"
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {thumbPreview && (
                    <img
                      src={thumbPreview}
                      alt="Pratinjau thumbnail"
                      className="h-20 w-36 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => thumbInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-600 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300"
                  >
                    <ImageIcon className="h-4 w-4" />
                    <span>{form.thumbFile ? form.thumbFile.name : "Upload thumbnail kustom (JPG/PNG/WebP)"}</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Deskripsi Video
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Deskripsi singkat isi video..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <ToggleSwitch
                checked={form.is_published}
                onChange={(val) => setForm((p) => ({ ...p, is_published: val }))}
                label="Status Publikasi"
                description={form.is_published ? "Langsung tampil di halaman Video Pembangunan ZI" : "Disimpan sebagai draft"}
              />

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setOpenForm(false)}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : editingItem ? "Simpan Perubahan" : "Simpan Video"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Video Player Modal */}
      {playVideo && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setPlayVideo(null)}
        >
          <div
            className="relative w-full max-w-4xl overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <p className="truncate pr-4 text-sm font-bold text-white">{playVideo.title}</p>
              <button
                type="button"
                onClick={() => setPlayVideo(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="relative aspect-video w-full bg-black">
              {playVideo.videoType === "upload" ? (
                <video src={playVideo.videoFileUrl} controls autoPlay className="h-full w-full" />
              ) : (
                <iframe
                  src={playVideo.embedUrl}
                  title={playVideo.title}
                  className="h-full w-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              )}
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deletingId)}
        onConfirm={handleDelete}
        onCancel={() => setDeletingId(null)}
        loading={deleting}
        title="Hapus Video ZI?"
        description="Video beserta file thumbnail yang terunggah akan dihapus permanen."
      />
    </section>
  );
}
