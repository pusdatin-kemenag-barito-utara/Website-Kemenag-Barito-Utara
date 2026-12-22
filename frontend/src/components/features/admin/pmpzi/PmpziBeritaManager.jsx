"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Plus,
  Search,
  Newspaper,
  Eye,
  Pencil,
  Trash2,
  Upload,
  ChevronUp,
  ChevronDown,
  X,
  CheckCircle2,
  BarChart3,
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
import { sanitizeEditorHtml } from "@/lib/berita-utils";
import {
  PMPZI_BERITA_CATEGORIES,
  resolvePmpziBerita,
  slugifyPmpzi,
  toDateInputValue,
  formatFileSize,
} from "@/lib/pmpzi";

const CACHE_KEY = "admin_pmpzi_berita_v1";
const COLLECTION = "pmpzi_berita";
const MAX_IMG_BYTES = 5 * 1024 * 1024;

function buildEmptyForm() {
  return {
    title: "",
    category: PMPZI_BERITA_CATEGORIES[0],
    author: "Humas Kemenag Barut",
    published_at: toDateInputValue(),
    excerpt: "",
    content: "",
    is_published: true,
    coverFile: null,
  };
}

export default function PmpziBeritaManager() {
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
  const [coverPreview, setCoverPreview] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);
  const fileInputRef = useRef(null);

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
      const resolved = (records || []).map(resolvePmpziBerita).filter(Boolean);
      setItems(resolved);
      writeAdminCache(CACHE_KEY, resolved);
    } catch (err) {
      if (err?.name === "AbortError" || err?.isAbort) return;
      if (!hasItemsRef.current) {
        setError(err?.message || "Gagal memuat berita Zona Integritas.");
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
      if (coverPreview && coverPreview.startsWith("blob:")) {
        URL.revokeObjectURL(coverPreview);
      }
    };
  }, [coverPreview]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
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
  const totalViews = items.reduce((sum, i) => sum + (Number(i.views) || 0), 0);

  const handleOpenCreate = () => {
    setEditingItem(null);
    setForm(buildEmptyForm());
    setCoverPreview("");
    setOpenForm(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setForm({
      title: item.title,
      category: item.category || PMPZI_BERITA_CATEGORIES[0],
      author: item.author || "Humas Kemenag Barut",
      published_at: toDateInputValue(item.published_at),
      excerpt: item.excerpt,
      content: item.content,
      is_published: Boolean(item.is_published),
      coverFile: null,
    });
    setCoverPreview(item.coverUrl || "");
    setOpenForm(true);
  };

  const handleCoverChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Hanya file gambar (JPG, PNG, WebP, GIF) yang diperbolehkan.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_IMG_BYTES) {
      setError("Ukuran gambar sampul maksimal 5 MB.");
      e.target.value = "";
      return;
    }
    if (coverPreview && coverPreview.startsWith("blob:")) {
      URL.revokeObjectURL(coverPreview);
    }
    setCoverPreview(URL.createObjectURL(file));
    setForm((p) => ({ ...p, coverFile: file }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Judul berita wajib diisi.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const pb = getPocketBase();
      const fd = new FormData();
      fd.append("title", form.title.trim());
      fd.append("slug", editingItem?.slug || slugifyPmpzi(form.title));
      fd.append("category", form.category || PMPZI_BERITA_CATEGORIES[0]);
      fd.append("author", form.author.trim() || "Humas Kemenag Barut");
      fd.append("excerpt", form.excerpt.trim());
      fd.append("content", form.content);
      fd.append("is_published", String(Boolean(form.is_published)));
      const dateStr = form.published_at
        ? `${form.published_at} 09:00:00.000Z`
        : new Date().toISOString().replace("T", " ");
      fd.append("published_at", dateStr);

      if (!editingItem) {
        fd.append("sort_order", String(items.length + 1));
        fd.append("views", "0");
      }

      if (form.coverFile) {
        fd.append("cover_file", form.coverFile);
      }

      let record = editingItem
        ? await pb.collection(COLLECTION).update(editingItem.id, fd)
        : await pb.collection(COLLECTION).create(fd);

      if (record?.cover_file && (form.coverFile || !record.cover_image)) {
        const publicUrl = getPocketBaseFileUrl(record, record.cover_file);
        if (publicUrl) {
          record = await pb.collection(COLLECTION).update(record.id, { cover_image: publicUrl });
        }
      }

      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:berita");
      notifyPmpziUpdated(COLLECTION);
      setMessage(editingItem ? "Berita ZI berhasil diperbarui." : "Berita ZI baru berhasil ditambahkan.");
      setOpenForm(false);
      setEditingItem(null);
      setForm(buildEmptyForm());
      setCoverPreview("");
      fetchItems();
    } catch (err) {
      setError(err?.message || "Gagal menyimpan berita ZI.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item) => {
    const nextState = !item.is_published;
    setTogglingId(item.id);
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, is_published: nextState } : it)));
    try {
      const pb = getPocketBase();
      await pb.collection(COLLECTION).update(item.id, { is_published: nextState });
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:berita");
      notifyPmpziUpdated(COLLECTION);
      setMessage(nextState ? "Berita ZI tayang di halaman publik." : "Berita ZI dialihkan ke draft.");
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
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:berita");
      notifyPmpziUpdated(COLLECTION);
      writeAdminCache(CACHE_KEY, normalized);
    } catch (err) {
      setItems(prev);
      setError(err?.message || "Gagal memperbarui urutan berita.");
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const pb = getPocketBase();
      await pb.collection(COLLECTION).delete(deletingId);
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:berita");
      notifyPmpziUpdated(COLLECTION);
      setMessage("Berita ZI berhasil dihapus.");
      setDeletingId(null);
      fetchItems();
    } catch (err) {
      setError(err?.message || "Gagal menghapus berita ZI.");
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
            Berita Zona Integritas
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            Kelola artikel dan kabar pembangunan Zona Integritas (WBK/WBBM) yang tampil pada submenu Berita Zona Integritas.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-500 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>Tambah Berita ZI</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Berita ZI</p>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{items.length}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
              <Newspaper className="h-5 w-5" />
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
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Pembaca</p>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{totalViews.toLocaleString("id-ID")}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400">
              <BarChart3 className="h-5 w-5" />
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
              placeholder="Cari judul, ringkasan, atau penulis..."
              className="w-full rounded-xl border border-slate-200/80 bg-white py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-800 dark:bg-slate-900/80 dark:text-white"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
          >
            <option value="all">Semua Kategori</option>
            {PMPZI_BERITA_CATEGORIES.map((c) => (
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
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Memuat Berita ZI...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center p-8 text-center">
            <Newspaper className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Belum Ada Berita ZI
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Klik Tambah Berita ZI untuk mempublikasikan artikel pembangunan Zona Integritas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
                  <th className="w-16 px-4 py-3.5 text-center">Urut</th>
                  <th className="w-28 px-4 py-3.5">Sampul</th>
                  <th className="px-4 py-3.5">Artikel</th>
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
                      {item.coverUrl ? (
                        <img
                          src={item.coverUrl}
                          alt={item.title}
                          className="h-14 w-24 rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                        />
                      ) : (
                        <div className="flex h-14 w-24 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-slate-300 dark:border-slate-700 dark:bg-slate-800">
                          <ImageIcon className="h-5 w-5" />
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${item.badgeColor}`}>
                          {item.category}
                        </span>
                        <span className="text-[11px] text-slate-400">{item.date}</span>
                        <span className="text-[11px] text-slate-400">• {item.views} views</span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900 dark:text-white line-clamp-1">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-1">{item.author}</p>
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
                        <ActionIconButton title="Pratinjau" variant="sky" onClick={() => setPreviewItem(item)}>
                          <Eye />
                        </ActionIconButton>
                        <ActionIconButton title="Edit Berita" onClick={() => handleOpenEdit(item)}>
                          <Pencil />
                        </ActionIconButton>
                        <ActionIconButton title="Hapus Berita" variant="danger" onClick={() => setDeletingId(item.id)}>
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
                  {editingItem ? "Edit Berita ZI" : "Tambah Berita ZI Baru"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Artikel akan tampil dinamis pada halaman publik Berita Zona Integritas.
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
              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Judul Berita <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Masukkan judul berita Zona Integritas..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
                    {PMPZI_BERITA_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Penulis / Unit
                  </label>
                  <input
                    type="text"
                    value={form.author}
                    onChange={(e) => setForm((p) => ({ ...p, author: e.target.value }))}
                    placeholder="Humas Kemenag Barut"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Tanggal Terbit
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
                  Gambar Sampul (Opsional)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleCoverChange}
                  className="hidden"
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  {coverPreview && (
                    <img
                      src={coverPreview}
                      alt="Pratinjau sampul"
                      className="h-24 w-40 rounded-2xl border border-slate-200 object-cover dark:border-slate-700"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-xs font-bold text-slate-600 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {form.coverFile
                        ? `${form.coverFile.name} (${formatFileSize(form.coverFile.size)})`
                        : "Pilih foto sampul JPG/PNG/WebP (maks. 5 MB)"}
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Ringkasan Berita
                </label>
                <textarea
                  rows={2}
                  value={form.excerpt}
                  onChange={(e) => setForm((p) => ({ ...p, excerpt: e.target.value }))}
                  placeholder="Ringkasan singkat yang muncul di kartu berita..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Isi Berita Lengkap
                </label>
                <textarea
                  rows={7}
                  value={form.content}
                  onChange={(e) => setForm((p) => ({ ...p, content: e.target.value }))}
                  placeholder="Tulis isi berita lengkap (mendukung teks multi-paragraf atau HTML)..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <ToggleSwitch
                checked={form.is_published}
                onChange={(val) => setForm((p) => ({ ...p, is_published: val }))}
                label="Status Publikasi"
                description={form.is_published ? "Langsung tampil di halaman publik Berita ZI" : "Disimpan sebagai draft"}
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
                  {saving ? "Menyimpan..." : editingItem ? "Simpan Perubahan" : "Simpan Berita"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm" onClick={() => setPreviewItem(null)}>
          <div
            className="relative flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
              <div className="flex items-center gap-2">
                <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${previewItem.badgeColor}`}>
                  {previewItem.category}
                </span>
                <span className="text-xs text-slate-400">• {previewItem.date}</span>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-5 overflow-y-auto p-6 sm:p-8">
              {previewItem.coverUrl && (
                <img src={previewItem.coverUrl} alt={previewItem.title} className="max-h-72 w-full rounded-2xl object-cover" />
              )}
              <h2 className="text-2xl font-black text-white">{previewItem.title}</h2>
              <p className="text-xs text-slate-400">Oleh {previewItem.author} • {previewItem.views} dilihat</p>
              <div
                className="prose prose-invert max-w-none whitespace-pre-line text-sm leading-relaxed text-slate-300"
                dangerouslySetInnerHTML={{ __html: sanitizeEditorHtml(previewItem.content) }}
              />
            </div>
          </div>
        </div>
      )}

      <DeleteConfirmModal
        open={Boolean(deletingId)}
        onConfirm={handleDelete}
        onCancel={() => setDeletingId(null)}
        loading={deleting}
        title="Hapus Berita ZI?"
        description="Berita beserta gambar sampulnya akan dihapus permanen dari sistem."
      />
    </section>
  );
}
